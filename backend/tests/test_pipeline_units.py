from datetime import datetime, timedelta, timezone
from pathlib import Path
import sys
from unittest.mock import MagicMock

import numpy as np
from PIL import Image
import pytest
import torch
import trimesh

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.schemas import JobStatus
from app.services.background import (
    NoObjectDetectedError,
    composite_and_resize,
    prepare_foreground,
    remove_background,
)
from app.services.job_store import JobStore
from app.services.reconstruct import ReconstructionOOMError, image_to_mesh


def _make_rgba_square_object(size: int = 128) -> Image.Image:
    arr = np.zeros((size, size, 4), dtype=np.uint8)
    arr[32:96, 32:96] = [200, 90, 40, 255]
    return Image.fromarray(arr, mode="RGBA")


def test_remove_background_preserves_existing_alpha():
    rgba_in = _make_rgba_square_object(128)
    out = remove_background(rgba_in)
    assert out.mode == "RGBA"
    assert out.size == (128, 128)


def test_remove_background_rejects_empty_alpha():
    empty = Image.new("RGBA", (128, 128), (0, 0, 0, 0))
    with pytest.raises(NoObjectDetectedError):
        remove_background(empty)


def test_composite_and_resize_uses_neutral_gray():
    rgba_in = _make_rgba_square_object(128)
    _, cleaned = prepare_foreground(rgba_in, foreground_ratio=0.85)
    assert cleaned.mode == "RGB"
    assert cleaned.width == cleaned.height
    # Corner pixel should be neutral 50% gray (int(0.5 * 255) == 127).
    corner = cleaned.getpixel((0, 0))
    assert corner == (127, 127, 127)


def test_composite_and_resize_rejects_blank():
    empty = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    with pytest.raises(NoObjectDetectedError):
        composite_and_resize(empty)


def test_image_to_mesh_retries_once_on_cuda_oom(monkeypatch):
    calls = []
    dummy_mesh = trimesh.creation.box()

    class DummyRenderer:
        def set_chunk_size(self, _size: int) -> None:
            pass

    class DummyModel:
        renderer = DummyRenderer()

    def fake_get_model(**_kwargs):
        return DummyModel(), "cuda:0"

    def fake_run_once(_model, _device, _image, mc_resolution, chunk_size):
        calls.append((mc_resolution, chunk_size))
        if len(calls) == 1:
            raise torch.cuda.OutOfMemoryError("CUDA out of memory")
        return dummy_mesh

    monkeypatch.setattr("app.services.reconstruct.get_model", fake_get_model)
    monkeypatch.setattr("app.services.reconstruct._run_once", fake_run_once)
    monkeypatch.setattr("app.services.reconstruct.torch.cuda.empty_cache", lambda: None)

    result = image_to_mesh(Image.new("RGB", (64, 64)), mc_resolution=256, chunk_size=4096)
    assert result is dummy_mesh
    assert calls == [(256, 4096), (128, 2048)]


def test_image_to_mesh_raises_oom_when_retry_also_fails(monkeypatch):
    class DummyModel:
        renderer = MagicMock()

    monkeypatch.setattr("app.services.reconstruct.get_model", lambda **_k: (DummyModel(), "cuda:0"))

    def always_oom(*_args, **_kwargs):
        raise RuntimeError("CUDA out of memory")

    monkeypatch.setattr("app.services.reconstruct._run_once", always_oom)
    monkeypatch.setattr("app.services.reconstruct.torch.cuda.empty_cache", lambda: None)

    with pytest.raises(ReconstructionOOMError):
        image_to_mesh(Image.new("RGB", (64, 64)), mc_resolution=128, chunk_size=2048)


def test_job_store_cleanup_expired(tmp_path: Path):
    jobs_dir = tmp_path / "jobs"
    store = JobStore(jobs_dir)

    old_file = jobs_dir / "old-job" / "input.png"
    old_file.parent.mkdir(parents=True, exist_ok=True)
    old_file.write_bytes(b"abc")
    store.create("old-job", old_file)
    store.update("old-job", status=JobStatus.DONE, stage="exporting", progress=100)

    # Backdate updated_at past TTL.
    old_ts = (datetime.now(timezone.utc) - timedelta(hours=2)).isoformat()
    with store._lock:
        store._jobs["old-job"].updated_at = old_ts
        store._write_disk(store._jobs["old-job"])

    fresh_file = jobs_dir / "fresh-job" / "input.png"
    fresh_file.parent.mkdir(parents=True, exist_ok=True)
    fresh_file.write_bytes(b"xyz")
    store.create("fresh-job", fresh_file)

    removed = store.cleanup_expired(ttl_seconds=3600)
    assert removed == 1
    assert store.get("old-job") is None
    assert not (jobs_dir / "old-job").exists()
    assert store.get("fresh-job") is not None
