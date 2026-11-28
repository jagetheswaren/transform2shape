import numpy as np
import trimesh

from app.services.print_analysis import overhang_report
from app.utils.logging import get_logger

logger = get_logger(__name__)


def _count_components(mesh: trimesh.Trimesh) -> int:
    if len(mesh.faces) == 0:
        return 0
    return len(mesh.split(only_watertight=False))


def _orient_and_ground(mesh: trimesh.Trimesh) -> trimesh.Trimesh:
    oriented = mesh.copy()
    if len(oriented.vertices) == 0:
        return oriented

    # TripoSR outputs front=+X, right=+Y, up=+Z; rotate to Three.js front=+Z, right=+X, up=+Y.
    oriented.apply_transform(trimesh.transformations.rotation_matrix(-np.pi / 2, [1, 0, 0]))
    oriented.apply_transform(trimesh.transformations.rotation_matrix(-np.pi / 2, [0, 1, 0]))

    bounds = oriented.bounds
    center_xz = [(bounds[0][0] + bounds[1][0]) / 2.0, bounds[0][1], (bounds[0][2] + bounds[1][2]) / 2.0]
    oriented.apply_translation([-center_xz[0], -center_xz[1], -center_xz[2]])
    return oriented


def run_mesh_doctor(
    raw_mesh: trimesh.Trimesh,
    height_mm: float = 100.0,
    simplify_faces: int | None = None,
) -> tuple[trimesh.Trimesh, trimesh.Trimesh, dict]:
    """Repair raw TripoSR mesh, scale to unit GLB + real-size mm, and build quality report."""
    components_before = _count_components(raw_mesh)
    watertight_before = bool(raw_mesh.is_watertight)
    faces_before = int(len(raw_mesh.faces))
    broken_before = int(len(trimesh.repair.broken_faces(raw_mesh))) if faces_before > 0 else 0

    notes: list[str] = ["Back side is estimated by the AI."]
    candidate = raw_mesh.copy()

    # 1. Largest connected component by surface area
    parts = candidate.split(only_watertight=False)
    if len(parts) > 1:
        candidate = max(parts, key=lambda part: float(part.area))

    # 2. Remove degenerate and duplicate faces
    if len(candidate.faces) > 0:
        candidate.update_faces(candidate.nondegenerate_faces())
        candidate.update_faces(candidate.unique_faces())
        candidate.remove_unreferenced_vertices()

    # 3. Fix normals and fill small holes
    if len(candidate.faces) > 0:
        trimesh.repair.fix_normals(candidate)
        try:
            trimesh.repair.fill_holes(candidate)
        except Exception as exc:
            logger.debug("Skipping fill_holes: %s", exc)

    # Guard: never make a single-component watertight mesh worse.
    if len(candidate.faces) == 0 or (
        watertight_before and not candidate.is_watertight and components_before == 1
    ):
        candidate = raw_mesh.copy()
        notes.append("Kept original mesh geometry because repair reduced integrity.")

    # 4. Optional decimation
    if simplify_faces is not None and 200 <= simplify_faces < len(candidate.faces):
        try:
            simplified = candidate.simplify_quadric_decimation(face_count=simplify_faces)
            if len(simplified.faces) > 0:
                candidate = simplified
                notes.append(f"Simplified mesh to {len(candidate.faces)} faces.")
        except Exception as exc:
            logger.warning("Mesh simplification skipped: %s", exc)

    components_after = _count_components(candidate)
    watertight_after = bool(candidate.is_watertight)
    faces_after = int(len(candidate.faces))
    broken_after = int(len(trimesh.repair.broken_faces(candidate))) if faces_after > 0 else 0
    holes_filled = max(0, broken_before - broken_after)

    # 5. Orient Y-up, center XZ, sit on floor y=0
    grounded = _orient_and_ground(candidate)

    # Viewer mesh: longest dimension == 1.0 unit (centered vertically around 0 for turntable)
    viewer_mesh = grounded.copy()
    if len(viewer_mesh.vertices) > 0:
        max_extent = float(np.max(viewer_mesh.extents))
        if max_extent > 1e-6:
            viewer_mesh.apply_scale(1.0 / max_extent)
        viewer_mesh.apply_translation([0.0, -viewer_mesh.bounds.mean(axis=0)[1], 0.0])

    # Print mesh: Y height == height_mm millimeters, sitting on floor y=0
    print_mesh = grounded.copy()
    if len(print_mesh.vertices) > 0:
        cur_height = float(print_mesh.extents[1])
        if cur_height > 1e-6:
            print_mesh.apply_scale(height_mm / cur_height)

    size_mm = (
        [round(float(v), 1) for v in print_mesh.extents]
        if len(print_mesh.vertices) > 0
        else [0.0, 0.0, 0.0]
    )

    volume_cm3: float | None = None
    if watertight_after and len(print_mesh.faces) > 0:
        vol_mm3 = abs(float(print_mesh.volume))
        volume_cm3 = round(vol_mm3 / 1000.0, 2)

    _bad_faces, overhang_percent = overhang_report(viewer_mesh)

    print_ready = bool(watertight_after and components_after == 1 and height_mm > 0)
    if not watertight_after:
        notes.append("Mesh still has open boundary edges; repair in a slicer before printing.")
    if overhang_percent >= 25.0:
        notes.append(f"About {overhang_percent:.0f}% of surface area has >45 deg overhangs (supports likely needed).")

    logger.info(
        "Mesh Doctor: comps %d->%d | faces %d->%d | watertight %s->%s | holes_fixed=%d | size_mm=%s",
        components_before,
        components_after,
        faces_before,
        faces_after,
        watertight_before,
        watertight_after,
        holes_filled,
        size_mm,
    )

    report = {
        "components_before": components_before,
        "components_after": components_after,
        "watertight_before": watertight_before,
        "watertight_after": watertight_after,
        "holes_filled": holes_filled,
        "faces_before": faces_before,
        "faces_after": faces_after,
        "size_mm": size_mm,
        "volume_cm3": volume_cm3,
        "overhang_percent": overhang_percent,
        "print_ready": print_ready,
        "notes": notes,
    }
    return viewer_mesh, print_mesh, report
