from pathlib import Path
import sys
from threading import Lock
import types
from typing import Any

import numpy as np
from PIL import Image
import torch
import trimesh

from app.config import Settings
from app.utils.logging import get_logger

logger = get_logger(__name__)

_TRIPOSR_DIR = Path(__file__).resolve().parents[3] / "third_party" / "TripoSR"
if _TRIPOSR_DIR.exists() and str(_TRIPOSR_DIR) not in sys.path:
    sys.path.insert(0, str(_TRIPOSR_DIR))

_model_lock = Lock()
_model: Any = None
_device: str | None = None

PRESET_RESOLUTIONS = {
    "fast": 128,
    "balanced": 192,
    "high": 256,
}


class ModelLoadError(RuntimeError):
    pass


class ReconstructionOOMError(RuntimeError):
    pass


def resolve_preset(preset: str, settings: Settings) -> tuple[int, str, str | None]:
    choice = preset.lower().strip()
    if choice in PRESET_RESOLUTIONS:
        return PRESET_RESOLUTIONS[choice], choice, None

    if not torch.cuda.is_available():
        return (
            PRESET_RESOLUTIONS["fast"],
            "fast",
            "Used Fast mode (128) because no CUDA GPU is available.",
        )

    try:
        free_bytes, _total_bytes = torch.cuda.mem_get_info()
        free_mb = free_bytes / (1024 * 1024)
    except Exception:
        free_mb = 0.0

    if free_mb >= settings.vram_high_min_mb:
        return PRESET_RESOLUTIONS["high"], "high", None
    if free_mb >= settings.vram_balanced_min_mb:
        return PRESET_RESOLUTIONS["balanced"], "balanced", None
    return (
        PRESET_RESOLUTIONS["fast"],
        "fast",
        f"Used Fast mode (128) because free GPU memory is limited ({free_mb:.0f} MB free).",
    )


def _ensure_torchmcubes() -> None:
    try:
        import torchmcubes  # noqa: F401
        return
    except ImportError:
        pass

    from skimage.measure import marching_cubes as skimage_mcubes

    logger.warning(
        "torchmcubes is not installed; using scikit-image CPU marching_cubes fallback."
    )
    shim = types.ModuleType("torchmcubes")

    def marching_cubes(volume: torch.Tensor, isolevel: float = 0.0):
        vol = volume.detach().cpu().numpy().astype(np.float32)
        if vol.size == 0 or vol.min() >= isolevel or vol.max() <= isolevel:
            return torch.zeros((0, 3), dtype=torch.float32), torch.zeros((0, 3), dtype=torch.long)
        verts, faces, _normals, _values = skimage_mcubes(
            vol,
            level=float(isolevel),
            gradient_direction="ascent",
        )
        verts_zyx = np.ascontiguousarray(verts[:, [2, 1, 0]], dtype=np.float32)
        faces_i64 = np.ascontiguousarray(faces, dtype=np.int64)
        return torch.from_numpy(verts_zyx), torch.from_numpy(faces_i64)

    shim.marching_cubes = marching_cubes
    sys.modules["torchmcubes"] = shim


def get_device() -> str:
    return "cuda:0" if torch.cuda.is_available() else "cpu"


def is_model_loaded() -> bool:
    return _model is not None


def get_model(
    model_id: str = "stabilityai/TripoSR",
    chunk_size: int = 8192,
) -> tuple[Any, str]:
    global _model, _device
    if _model is not None and _device is not None:
        return _model, _device

    with _model_lock:
        if _model is not None and _device is not None:
            return _model, _device

        _ensure_torchmcubes()
        try:
            from tsr.system import TSR
        except Exception as exc:
            raise ModelLoadError(
                f"Failed to import TripoSR from {_TRIPOSR_DIR}: {exc}"
            ) from exc

        device = get_device()
        if device == "cpu":
            logger.warning(
                "CUDA GPU not available; running TripoSR on CPU (inference will be slow)."
            )
        else:
            logger.info("Loading TripoSR on %s (%s)", device, torch.cuda.get_device_name(0))

        try:
            model = TSR.from_pretrained(
                model_id,
                config_name="config.yaml",
                weight_name="model.ckpt",
            )
            model.renderer.set_chunk_size(chunk_size)
            model.to(device)
        except Exception as exc:
            raise ModelLoadError(
                f"Could not download or load TripoSR weights ({model_id}): {exc}"
            ) from exc

        _model = model
        _device = device
        return _model, _device


def _is_oom_error(exc: BaseException) -> bool:
    if isinstance(exc, torch.cuda.OutOfMemoryError):
        return True
    return "out of memory" in str(exc).lower()


def _run_once(
    model: Any,
    device: str,
    image: Image.Image,
    mc_resolution: int,
    chunk_size: int,
) -> trimesh.Trimesh:
    model.renderer.set_chunk_size(chunk_size)
    with torch.no_grad():
        scene_codes = model([image], device=device)
        meshes = model.extract_mesh(
            scene_codes,
            has_vertex_color=True,
            resolution=mc_resolution,
        )
    return meshes[0]


def image_to_mesh(
    image: Image.Image,
    mc_resolution: int = 256,
    chunk_size: int = 8192,
    model_id: str = "stabilityai/TripoSR",
) -> trimesh.Trimesh:
    model, device = get_model(model_id=model_id, chunk_size=chunk_size)

    try:
        return _run_once(model, device, image, mc_resolution, chunk_size)
    except Exception as exc:
        if not _is_oom_error(exc) or device == "cpu":
            raise

        fallback_res = max(64, mc_resolution // 2)
        fallback_chunk = min(chunk_size, 2048) if chunk_size > 0 else 2048
        logger.warning(
            "CUDA out of memory at mc_resolution=%d, chunk_size=%d; retrying at mc_resolution=%d, chunk_size=%d",
            mc_resolution,
            chunk_size,
            fallback_res,
            fallback_chunk,
        )
        torch.cuda.empty_cache()
        try:
            return _run_once(model, device, image, fallback_res, fallback_chunk)
        except Exception as retry_exc:
            if _is_oom_error(retry_exc):
                torch.cuda.empty_cache()
                raise ReconstructionOOMError(
                    "GPU ran out of memory even at reduced resolution. Close other GPU apps or pick Fast mode."
                ) from retry_exc
            raise
