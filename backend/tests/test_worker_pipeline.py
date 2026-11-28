from pathlib import Path
import sys
import threading

from PIL import Image
import trimesh

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.config import Settings
from app.schemas import JobStatus
from app.services.background import NoObjectDetectedError
from app.services.job_store import JobStore
from app.services.reconstruct import ReconstructionOOMError
from app.services.worker import JobWorker


def test_worker_real_pipeline_stages_and_report(tmp_path: Path, monkeypatch):
    storage = tmp_path / "storage"
    jobs_dir = storage / "jobs"
    store = JobStore(jobs_dir)
    settings = Settings(storage_dir=storage, job_timeout_seconds=10)
    worker = JobWorker(store, settings)

    job_dir = jobs_dir / "job-real-1"
    job_dir.mkdir(parents=True, exist_ok=True)
    input_path = job_dir / "input.png"
    img = Image.new("RGBA", (128, 128), (0, 0, 0, 0))
    for y in range(24, 104):
        for x in range(24, 104):
            img.putpixel((x, y), (200, 80, 40, 255))
    img.save(input_path)

    store.create("job-real-1", input_path, preset="auto", height_mm=100.0)

    monkeypatch.setattr(
        "app.services.worker.resolve_preset",
        lambda _p, _s: (128, "fast", "Used Fast mode because free GPU memory is limited."),
    )
    monkeypatch.setattr(
        "app.services.worker.image_to_mesh",
        lambda *_args, **_kwargs: trimesh.creation.box(extents=[1.0, 2.0, 1.0]),
    )

    worker._process_job("job-real-1", threading.Event())
    rec = store.get("job-real-1")
    assert rec is not None
    assert rec.status == JobStatus.DONE
    assert rec.progress == 100
    assert rec.has_preview is True
    assert rec.preset_used == "fast"
    assert rec.report is not None and rec.report["print_ready"] is True
    assert (job_dir / "model.glb").exists()
    assert (job_dir / "overhang.glb").exists()
    assert (job_dir / "model.obj").exists()
    assert (job_dir / "model.stl").exists()


def test_worker_handles_no_object_and_oom_cleanly(tmp_path: Path, monkeypatch):
    storage = tmp_path / "storage"
    jobs_dir = storage / "jobs"
    store = JobStore(jobs_dir)
    settings = Settings(storage_dir=storage)
    worker = JobWorker(store, settings)

    for jid, exc in [
        ("job-empty", NoObjectDetectedError("No clear foreground object was detected.")),
        ("job-oom", ReconstructionOOMError("GPU ran out of memory.")),
    ]:
        jdir = jobs_dir / jid
        jdir.mkdir(parents=True, exist_ok=True)
        inp = jdir / "input.png"
        Image.new("RGB", (128, 128), (10, 10, 10)).save(inp)
        store.create(jid, inp)

        if isinstance(exc, NoObjectDetectedError):
            monkeypatch.setattr(
                "app.services.worker.prepare_foreground",
                lambda *_a, **_k: (_ for _ in ()).throw(exc),
            )
        else:
            monkeypatch.setattr(
                "app.services.worker.prepare_foreground",
                lambda im, **_k: (im.convert("RGBA"), im.convert("RGB")),
            )
            monkeypatch.setattr(
                "app.services.worker.resolve_preset",
                lambda _p, _s: (128, "fast", None),
            )
            monkeypatch.setattr(
                "app.services.worker.image_to_mesh",
                lambda *_a, **_k: (_ for _ in ()).throw(exc),
            )

        worker._process_job(jid, threading.Event())
        rec = store.get(jid)
        assert rec is not None
        assert rec.status == JobStatus.FAILED
        assert rec.error == str(exc)


def test_invalid_height_and_report_not_ready(client):
    from tests.conftest import make_image_bytes

    png = make_image_bytes("PNG", (128, 128))
    bad_h = client.post("/api/jobs", files={"file": ("a.png", png, "image/png")}, data={"height_mm": "2"})
    assert bad_h.status_code == 400
    assert bad_h.json()["error"]["code"] == "INVALID_HEIGHT"

    bad_s = client.post("/api/jobs", files={"file": ("a.png", png, "image/png")}, data={"simplify_faces": "50"})
    assert bad_s.status_code == 400
    assert bad_s.json()["error"]["code"] == "INVALID_SIMPLIFY_FACES"

    missing_rep = client.get("/api/jobs/unknown/report")
    assert missing_rep.status_code == 404
