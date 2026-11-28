from pathlib import Path

import numpy as np
import trimesh

from app.services.mesh_doctor import run_mesh_doctor
from app.services.print_analysis import export_overhang_glb, overhang_report


def clean_mesh(mesh: trimesh.Trimesh) -> trimesh.Trimesh:
    viewer_mesh, _print_mesh, _report = run_mesh_doctor(mesh)
    return viewer_mesh


def normalize_mesh(mesh: trimesh.Trimesh) -> trimesh.Trimesh:
    norm = mesh.copy()
    if len(norm.vertices) == 0:
        return norm

    # Ensure Y-up center-at-origin unit normalization for standalone callers.
    max_extent = float(np.max(norm.extents))
    if max_extent > 1e-6 and not np.isclose(max_extent, 1.0, atol=1e-4):
        norm.apply_transform(trimesh.transformations.rotation_matrix(-np.pi / 2, [1, 0, 0]))
        norm.apply_transform(trimesh.transformations.rotation_matrix(-np.pi / 2, [0, 1, 0]))
        norm.apply_translation(-norm.bounds.mean(axis=0))
        norm.apply_scale(1.0 / float(np.max(norm.extents)))
    else:
        norm.apply_translation(-norm.bounds.mean(axis=0))
    return norm


def export_mesh(
    viewer_mesh: trimesh.Trimesh,
    folder: Path,
    print_mesh: trimesh.Trimesh | None = None,
) -> dict[str, int]:
    folder.mkdir(parents=True, exist_ok=True)
    target_print = print_mesh if print_mesh is not None else viewer_mesh

    glb_path = folder / "model.glb"
    obj_path = folder / "model.obj"
    stl_path = folder / "model.stl"
    overhang_path = folder / "overhang.glb"

    viewer_mesh.export(glb_path, file_type="glb")
    target_print.export(obj_path, file_type="obj")
    target_print.export(stl_path, file_type="stl")

    bad_faces, _pct = overhang_report(viewer_mesh)
    overhang_bytes = export_overhang_glb(viewer_mesh, bad_faces, overhang_path)

    return {
        "glb_bytes": glb_path.stat().st_size,
        "obj_bytes": obj_path.stat().st_size,
        "stl_bytes": stl_path.stat().st_size,
        "overhang_bytes": overhang_bytes,
    }


def mesh_stats(mesh: trimesh.Trimesh) -> dict:
    extents = [round(float(v), 4) for v in mesh.extents] if len(mesh.vertices) > 0 else [0.0, 0.0, 0.0]
    return {
        "vertices": int(len(mesh.vertices)),
        "faces": int(len(mesh.faces)),
        "is_watertight": bool(mesh.is_watertight),
        "bounds": extents,
    }
