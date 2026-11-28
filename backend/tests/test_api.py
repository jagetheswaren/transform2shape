import threading
import time

from tests.conftest import make_image_bytes
from app.main import app
from app.services.job_store import JobStore


def _poll_until_terminal(client, job_id: str, timeout: float = 3.0) -> dict:
    deadline = time.monotonic() + timeout
    last = None
    while time.monotonic() < deadline:
        resp = client.get(f"/api/jobs/{job_id}")
        assert resp.status_code == 200
        last = resp.json()
        if last["status"] in ("done", "failed", "cancelled"):
            return last
        time.sleep(0.05)
    raise AssertionError(f"Job {job_id} did not finish; last={last}")


def test_health(client):
    resp = client.get("/api/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ok"
    assert data["version"] == "0.1.0-test"
    assert "model_loaded" in data
    assert "device" in data


def test_valid_upload_preview_and_downloads(client, test_settings):
    png_bytes = make_image_bytes("PNG", (128, 128))
    resp = client.post(
        "/api/jobs",
        files={"file": ("my_secret_photo.png", png_bytes, "image/png")},
    )
    assert resp.status_code == 202
    job_id = resp.json()["job_id"]

    job_dir = test_settings.storage_dir / "jobs" / job_id
    assert (job_dir / "input.png").exists()
    assert not (job_dir / "my_secret_photo.png").exists()

    final_data = _poll_until_terminal(client, job_id)
    assert final_data["status"] == "done"
    assert final_data["progress"] == 100
    assert final_data["has_preview"] is True
    assert final_data["error"] is None
    assert final_data["stats"]["vertices"] == 8
    assert final_data["files"]["glb_bytes"] == 9

    prev = client.get(f"/api/jobs/{job_id}/preview")
    assert prev.status_code == 200
    assert prev.headers["content-type"] == "image/png"

    for fmt, expected_mime in [
        ("glb", "model/gltf-binary"),
        ("obj", "text/plain"),
        ("stl", "model/stl"),
        ("overhang", "model/gltf-binary"),
    ]:
        dl = client.get(f"/api/jobs/{job_id}/model?format={fmt}")
        assert dl.status_code == 200
        assert expected_mime in dl.headers["content-type"]

    report_resp = client.get(f"/api/jobs/{job_id}/report")
    assert report_resp.status_code == 200
    assert report_resp.json()["print_ready"] is True

    sse = client.get(f"/api/jobs/{job_id}/events")
    assert sse.status_code == 200
    assert "text/event-stream" in sse.headers["content-type"]
    assert '"status": "done"' in sse.text

    bad_fmt = client.get(f"/api/jobs/{job_id}/model?format=fbx")
    assert bad_fmt.status_code == 400
    assert bad_fmt.json()["error"]["code"] == "INVALID_FORMAT"

    reloaded_store = JobStore(test_settings.storage_dir / "jobs")
    reloaded = reloaded_store.get(job_id)
    assert reloaded is not None
    assert reloaded.status.value == "done"


def test_wrong_file_type(client):
    bmp_bytes = make_image_bytes("BMP", (128, 128))
    resp = client.post("/api/jobs", files={"file": ("sample.bmp", bmp_bytes, "image/bmp")})
    assert resp.status_code == 400
    assert resp.json()["error"]["code"] == "UNSUPPORTED_MEDIA_TYPE"


def test_fake_image_with_png_extension(client):
    resp = client.post(
        "/api/jobs",
        files={"file": ("fake.png", b"not really a png image at all", "image/png")},
    )
    assert resp.status_code == 400
    assert resp.json()["error"]["code"] == "INVALID_IMAGE"


def test_too_large_file(client, test_settings):
    oversized = b"\x89PNG\r\n\x1a\n" + b"0" * (test_settings.max_upload_bytes + 1024)
    resp = client.post("/api/jobs", files={"file": ("huge.png", oversized, "image/png")})
    assert resp.status_code == 413
    assert resp.json()["error"]["code"] == "FILE_TOO_LARGE"


def test_image_too_small(client):
    tiny_png = make_image_bytes("PNG", (32, 32))
    resp = client.post("/api/jobs", files={"file": ("tiny.png", tiny_png, "image/png")})
    assert resp.status_code == 400
    assert resp.json()["error"]["code"] == "INVALID_DIMENSIONS"


def test_unknown_job_id(client):
    resp = client.get("/api/jobs/non-existent-id")
    assert resp.status_code == 404
    assert resp.json()["error"]["code"] == "JOB_NOT_FOUND"


def test_cancel_job(client):
    jpg_bytes = make_image_bytes("JPEG", (128, 128))
    create_resp = client.post("/api/jobs", files={"file": ("chair.jpg", jpg_bytes, "image/jpeg")})
    assert create_resp.status_code == 202
    job_id = create_resp.json()["job_id"]

    cancel_resp = client.delete(f"/api/jobs/{job_id}")
    assert cancel_resp.status_code == 200
    assert cancel_resp.json()["status"] == "cancelled"

    status_resp = client.get(f"/api/jobs/{job_id}")
    assert status_resp.status_code == 200
    assert status_resp.json()["status"] == "cancelled"


def test_rate_limit_with_x_forwarded_for(client):
    png_bytes = make_image_bytes("PNG", (128, 128))
    headers = {"X-Forwarded-For": "203.0.113.42, 10.0.0.1"}
    for _ in range(10):
        r = client.post("/api/jobs", files={"file": ("a.png", png_bytes, "image/png")}, headers=headers)
        assert r.status_code == 202

    blocked = client.post("/api/jobs", files={"file": ("a.png", png_bytes, "image/png")}, headers=headers)
    assert blocked.status_code == 429
    assert blocked.json()["error"]["code"] == "RATE_LIMITED"
    assert int(blocked.headers["retry-after"]) >= 1

    # Different IP is unaffected.
    other = client.post(
        "/api/jobs",
        files={"file": ("a.png", png_bytes, "image/png")},
        headers={"X-Forwarded-For": "203.0.113.99"},
    )
    assert other.status_code == 202


def test_job_timeout(test_settings):
    def slow_pipeline(_job_id: str, aborted_event: threading.Event) -> None:
        aborted_event.wait(timeout=3.0)

    from app.config import get_settings
    import app.main as main_module
    from fastapi.testclient import TestClient

    test_settings.job_timeout_seconds = 1
    app.dependency_overrides[get_settings] = lambda: test_settings
    orig = main_module.settings
    main_module.settings = test_settings
    app.state.test_pipeline_fn = slow_pipeline
    try:
        with TestClient(app) as tc:
            png_bytes = make_image_bytes("PNG", (128, 128))
            r = tc.post("/api/jobs", files={"file": ("slow.png", png_bytes, "image/png")})
            assert r.status_code == 202
            job_id = r.json()["job_id"]
            final_data = _poll_until_terminal(tc, job_id, timeout=3.0)
            assert final_data["status"] == "failed"
            assert "timed out" in final_data["error"].lower()
    finally:
        app.state.test_pipeline_fn = None
        main_module.settings = orig
        app.dependency_overrides.clear()


def test_queue_full_returns_503_with_retry_after(test_settings):
    blocker = threading.Event()

    def blocked_pipeline(_job_id: str, aborted_event: threading.Event) -> None:
        while not blocker.is_set() and not aborted_event.is_set():
            time.sleep(0.05)

    from app.config import get_settings
    import app.main as main_module
    from fastapi.testclient import TestClient

    test_settings.max_queue_size = 1
    app.dependency_overrides[get_settings] = lambda: test_settings
    orig = main_module.settings
    main_module.settings = test_settings
    app.state.test_pipeline_fn = blocked_pipeline
    try:
        with TestClient(app) as tc:
            png_bytes = make_image_bytes("PNG", (128, 128))
            r1 = tc.post("/api/jobs", files={"file": ("1.png", png_bytes, "image/png")})
            assert r1.status_code == 202
            time.sleep(0.05)
            r2 = tc.post("/api/jobs", files={"file": ("2.png", png_bytes, "image/png")})
            assert r2.status_code == 202
            r3 = tc.post("/api/jobs", files={"file": ("3.png", png_bytes, "image/png")})
            assert r3.status_code == 503
            assert r3.json()["error"]["code"] == "SERVER_BUSY"
            assert int(r3.headers["retry-after"]) >= 1
            blocker.set()
    finally:
        blocker.set()
        app.state.test_pipeline_fn = None
        main_module.settings = orig
        app.dependency_overrides.clear()
