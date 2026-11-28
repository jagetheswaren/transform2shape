from pathlib import Path

import numpy as np
import trimesh


def overhang_report(
    mesh: trimesh.Trimesh,
    max_angle_deg: float = 45.0,
) -> tuple[np.ndarray, float]:
    """Identify downward-facing overhangs on a Y-up mesh sitting near y=0."""
    if len(mesh.faces) == 0:
        return np.zeros((0,), dtype=bool), 0.0

    limit = -np.sin(np.radians(max_angle_deg))
    normals = mesh.face_normals
    floor_y = float(mesh.bounds[0][1])
    extent_y = max(1e-6, float(mesh.extents[1]))
    bed_tol = extent_y * 0.015
    on_floor = mesh.triangles_center[:, 1] < (floor_y + bed_tol)
    bad = (normals[:, 1] < limit) & (~on_floor)

    areas = mesh.area_faces
    total_area = float(areas.sum())
    if total_area <= 0.0:
        return bad, 0.0
    percent = round(float(areas[bad].sum() / total_area * 100.0), 1)
    return bad, percent


def export_overhang_glb(
    mesh: trimesh.Trimesh,
    bad_faces: np.ndarray,
    path: Path,
) -> int:
    colored = mesh.copy()
    if len(colored.faces) > 0:
        colors = np.tile(
            np.array([207, 201, 188, 255], dtype=np.uint8),
            (len(colored.faces), 1),
        )
        if len(bad_faces) == len(colored.faces):
            colors[bad_faces] = [228, 87, 46, 255]
        colored.visual = trimesh.visual.ColorVisuals(mesh=colored, face_colors=colors)
    colored.export(path, file_type="glb")
    return path.stat().st_size
