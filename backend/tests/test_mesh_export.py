from pathlib import Path
import sys

import numpy as np
import trimesh

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.services.mesh_export import clean_mesh, export_mesh, mesh_stats, normalize_mesh


def _make_noisy_box_with_island() -> trimesh.Trimesh:
    main_box = trimesh.creation.box(extents=[2.0, 4.0, 1.0])
    tiny_island = trimesh.creation.icosphere(subdivisions=0, radius=0.05)
    tiny_island.apply_translation([5.0, 5.0, 5.0])
    combined = trimesh.util.concatenate([main_box, tiny_island])
    colors = np.tile(np.array([[217, 83, 30, 255]], dtype=np.uint8), (len(combined.vertices), 1))
    combined.visual = trimesh.visual.ColorVisuals(mesh=combined, vertex_colors=colors)
    return combined


def test_clean_mesh_drops_small_island():
    raw = _make_noisy_box_with_island()
    cleaned = clean_mesh(raw)
    assert len(cleaned.faces) == 12
    assert len(cleaned.vertices) == 8


def test_normalize_mesh_unit_scale_and_centered():
    box = trimesh.creation.box(extents=[2.0, 4.0, 1.0])
    box.apply_translation([10.0, -5.0, 3.0])
    norm = normalize_mesh(box)

    assert np.allclose(norm.bounds.mean(axis=0), [0.0, 0.0, 0.0], atol=1e-5)
    assert np.isclose(np.max(norm.extents), 1.0, atol=1e-5)


def test_export_mesh_and_stats(tmp_path: Path):
    box = _make_noisy_box_with_island()
    cleaned = normalize_mesh(clean_mesh(box))

    sizes = export_mesh(cleaned, tmp_path)
    assert (tmp_path / "model.glb").exists()
    assert (tmp_path / "model.obj").exists()
    assert (tmp_path / "model.stl").exists()
    assert sizes["glb_bytes"] > 0
    assert sizes["obj_bytes"] > 0
    assert sizes["stl_bytes"] > 0

    obj_text = (tmp_path / "model.obj").read_text(encoding="utf-8")
    assert "v " in obj_text

    stats = mesh_stats(cleaned)
    assert stats["vertices"] == 8
    assert stats["faces"] == 12
    assert stats["is_watertight"] is True
    assert max(stats["bounds"]) == 1.0
