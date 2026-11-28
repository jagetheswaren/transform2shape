from io import BytesIO
from pathlib import Path
import sys
import threading
import time

from PIL import Image
import pytest
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.config import Settings, get_settings
from app.main import app
from app.schemas import JobStatus


@pytest.fixture()
def test_settings(tmp_path: Path) -> Settings:
    return Settings(
        app_version="0.1.0-test",
        allowed_origins="http://localhost:5173",
        storage_dir=tmp_path / "storage",
        max_upload_mb=1,
        min_image_dim=64,
        max_image_dim=8000,
        log_level="WARNING",
        job_timeout_seconds=2,
        job_ttl_seconds=60,
        rate_limit_per_hour=10,
        max_queue_size=20,
    )


@pytest.fixture()
def client(test_settings: Settings):
    app.dependency_overrides[get_settings] = lambda: test_settings
    import app.main as main_module

    original_settings = main_module.settings
    main_module.settings = test_settings

    def mock_pipeline(job_id: str, aborted_event: threading.Event) -> None:
        store = app.state.job_store
        job_dir = store.job_dir(job_id)

        store.update(job_id, status=JobStatus.PROCESSING, stage="removing_background", progress=25)
        make_image_pil((64, 64)).save(job_dir / "preview.png")
        store.update(job_id, has_preview=True)
        time.sleep(0.05)
        if aborted_event.is_set():
            return

        store.update(job_id, stage="reconstructing", progress=80)
        time.sleep(0.05)
        if aborted_event.is_set():
            return

        store.update(job_id, stage="cleaning_mesh", progress=90)
        (job_dir / "model.glb").write_bytes(b"glTF-mock")
        (job_dir / "model.obj").write_text("v 0 0 0\n", encoding="utf-8")
        (job_dir / "model.stl").write_bytes(b"solid mock\nendsolid mock\n")
        (job_dir / "overhang.glb").write_bytes(b"glTF-overhang")
        report = {
            "components_before": 2,
            "components_after": 1,
            "watertight_before": False,
            "watertight_after": True,
            "holes_filled": 1,
            "faces_before": 14,
            "faces_after": 12,
            "size_mm": [100.0, 100.0, 100.0],
            "volume_cm3": 1000.0,
            "overhang_percent": 12.5,
            "print_ready": True,
            "notes": ["Back side is estimated by the AI."],
        }
        store.update(
            job_id,
            status=JobStatus.DONE,
            stage="exporting",
            progress=100,
            preset_used="fast",
            notes=report["notes"],
            stats={"vertices": 8, "faces": 12, "is_watertight": True, "bounds": [1.0, 1.0, 1.0]},
            files={"glb_bytes": 9, "obj_bytes": 10, "stl_bytes": 24, "overhang_bytes": 13},
            report=report,
        )

    app.state.test_pipeline_fn = mock_pipeline
    try:
        with TestClient(app) as test_client:
            yield test_client
    finally:
        app.state.test_pipeline_fn = None
        main_module.settings = original_settings
        app.dependency_overrides.clear()


def make_image_pil(size: tuple[int, int] = (128, 128)) -> Image.Image:
    return Image.new("RGB", size, color=(120, 150, 180))


def make_image_bytes(fmt: str = "PNG", size: tuple[int, int] = (128, 128)) -> bytes:
    buf = BytesIO()
    make_image_pil(size).save(buf, format=fmt)
    return buf.getvalue()
