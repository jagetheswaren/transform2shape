from io import BytesIO
from pathlib import Path
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
import pytest
import trimesh

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.config import Settings
from app.services.mesh_doctor import run_mesh_doctor
from app.services.precheck import run_photo_coach
from app.services.print_analysis import overhang_report
from app.services.reconstruct import resolve_preset


def _rgba_object(size: int = 600, box: tuple[int, int, int, int] = (140, 140, 460, 460)) -> Image.Image:
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    draw.rectangle(box, fill=(210, 90, 45, 255))
    draw.rectangle([box[0] + 40, box[1] + 40, box[2] - 40, box[3] - 40], fill=(40, 60, 80, 255))
    return img


def test_photo_coach_good_image():
    settings = Settings()
    img = _rgba_object(600)
    res = run_photo_coach(img, settings)
    assert res.verdict in ("good", "warn")
    assert res.score >= 70
    assert res.duration_ms < 5000


def test_photo_coach_detects_dark_and_small_res():
    settings = Settings()
    dark = Image.new("RGBA", (200, 200), (5, 5, 5, 255))
    res = run_photo_coach(dark, settings)
    names = {c.name: c for c in res.checks}
    assert names["resolution"].status.value == "warn"
    assert names["brightness"].status.value == "warn"
    assert res.score < 100


def test_photo_coach_detects_blur_and_cropped():
    settings = Settings()
    # Edge-touching blurred rectangle
    cropped = _rgba_object(600, box=(0, 0, 580, 580)).filter(ImageFilter.GaussianBlur(radius=8))
    res = run_photo_coach(cropped, settings)
    names = {c.name: c for c in res.checks}
    assert names["blur"].status.value == "warn"
    assert names["cropped"].status.value == "warn"


def test_photo_coach_endpoint(client):
    buf = BytesIO()
    _rgba_object(600).save(buf, format="PNG")
    resp = client.post(
        "/api/precheck",
        files={"file": ("good.png", buf.getvalue(), "image/png")},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert "score" in body and "checks" in body


def test_mesh_doctor_repairs_broken_mesh_with_island_and_hole():
    box = trimesh.creation.box(extents=[1.0, 2.0, 1.0])
    # Punch a triangle hole in the box
    box.update_faces(np.arange(len(box.faces) - 1))
    island = trimesh.creation.icosphere(subdivisions=0, radius=0.05)
    island.apply_translation([5.0, 5.0, 5.0])
    broken = trimesh.util.concatenate([box, island])

    viewer_m, print_m, report = run_mesh_doctor(broken, height_mm=150.0)
    assert report["components_before"] == 2
    assert report["components_after"] == 1
    assert report["watertight_before"] is False
    assert report["watertight_after"] is True
    assert report["holes_filled"] >= 1
    assert report["print_ready"] is True
    assert report["volume_cm3"] is not None and report["volume_cm3"] > 0
    assert np.isclose(print_m.bounds[0][1], 0.0, atol=1e-4)
    assert np.isclose(print_m.extents[1], 150.0, atol=0.1)
    assert np.isclose(np.max(viewer_m.extents), 1.0, atol=1e-4)


def test_overhang_report_detects_underside():
    stem = trimesh.creation.box(extents=[0.4, 1.0, 0.4])
    stem.apply_translation([0.0, 0.5, 0.0])
    top = trimesh.creation.box(extents=[2.0, 0.4, 2.0])
    top.apply_translation([0.0, 1.2, 0.0])
    t_shape = trimesh.util.concatenate([stem, top])
    bad, pct = overhang_report(t_shape)
    assert bad.any()
    assert pct > 10.0


def test_vram_guard_auto_preset(monkeypatch):
    settings = Settings(vram_balanced_min_mb=2100, vram_high_min_mb=3800)
    monkeypatch.setattr("app.services.reconstruct.torch.cuda.is_available", lambda: True)

    monkeypatch.setattr(
        "app.services.reconstruct.torch.cuda.mem_get_info",
        lambda: (1500 * 1024 * 1024, 4096 * 1024 * 1024),
    )
    res, name, note = resolve_preset("auto", settings)
    assert (res, name) == (128, "fast")
    assert note is not None

    monkeypatch.setattr(
        "app.services.reconstruct.torch.cuda.mem_get_info",
        lambda: (2600 * 1024 * 1024, 4096 * 1024 * 1024),
    )
    res2, name2, note2 = resolve_preset("auto", settings)
    assert (res2, name2) == (192, "balanced")
    assert note2 is None
