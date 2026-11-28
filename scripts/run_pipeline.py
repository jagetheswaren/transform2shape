import argparse
from pathlib import Path
import sys
import time

from PIL import Image
import torch

ROOT_DIR = Path(__file__).resolve().parents[1]
BACKEND_DIR = ROOT_DIR / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.config import Settings
from app.services.background import prepare_foreground
from app.services.mesh_doctor import run_mesh_doctor
from app.services.mesh_export import export_mesh
from app.services.precheck import run_photo_coach
from app.services.reconstruct import get_model, image_to_mesh
from app.utils.logging import get_logger, setup_logging

setup_logging("INFO")
logger = get_logger("run_pipeline")


def main() -> None:
    parser = argparse.ArgumentParser(description="Run Photo Coach + rembg + TripoSR + Mesh Doctor.")
    parser.add_argument("image", type=Path, help="Path to input image.")
    parser.add_argument("--out", type=Path, default=Path("samples/out"), help="Output directory.")
    parser.add_argument("--mc-resolution", type=int, default=128, help="Marching cubes resolution.")
    parser.add_argument("--chunk-size", type=int, default=4096, help="TripoSR renderer chunk size.")
    parser.add_argument("--foreground-ratio", type=float, default=0.85, help="Foreground fill ratio.")
    parser.add_argument("--height-mm", type=float, default=100.0, help="Target print height in mm.")
    args = parser.parse_args()

    out_dir = args.out / args.image.stem
    out_dir.mkdir(parents=True, exist_ok=True)
    settings = Settings()

    if torch.cuda.is_available():
        torch.cuda.reset_peak_memory_stats()

    t0 = time.perf_counter()
    get_model(chunk_size=args.chunk_size)
    t_load = time.perf_counter() - t0

    with Image.open(args.image) as raw_img:
        coach = run_photo_coach(raw_img, settings)
        t1 = time.perf_counter()
        rgba, cleaned = prepare_foreground(raw_img, foreground_ratio=args.foreground_ratio)
        t_bg = time.perf_counter() - t1

    rgba.save(out_dir / "foreground_rgba.png")
    cleaned.save(out_dir / "cleaned_input.png")

    t2 = time.perf_counter()
    raw_mesh = image_to_mesh(
        cleaned,
        mc_resolution=args.mc_resolution,
        chunk_size=args.chunk_size,
    )
    if torch.cuda.is_available():
        torch.cuda.synchronize()
    t_recon = time.perf_counter() - t2

    t3 = time.perf_counter()
    viewer_mesh, print_mesh, report = run_mesh_doctor(raw_mesh, height_mm=args.height_mm)
    sizes = export_mesh(viewer_mesh, out_dir, print_mesh=print_mesh)
    t_export = time.perf_counter() - t3

    peak_mb = (
        torch.cuda.max_memory_allocated() / (1024 * 1024)
        if torch.cuda.is_available()
        else 0.0
    )
    logger.info(
        "Done %s | coach=%d(%s) | load=%.2fs bg=%.2fs recon=%.2fs export=%.2fs | peak_vram=%.1f MB",
        args.image.name,
        coach.score,
        coach.verdict,
        t_load,
        t_bg,
        t_recon,
        t_export,
        peak_mb,
    )
    logger.info("Report: %s | exports=%s", report, sizes)


if __name__ == "__main__":
    main()
