from threading import Lock
from typing import Any

import numpy as np
from PIL import Image, ImageOps
import rembg

from app.utils.logging import get_logger

logger = get_logger(__name__)

_rembg_lock = Lock()
_rembg_session: Any = None


class NoObjectDetectedError(RuntimeError):
    pass


def _get_rembg_session() -> Any:
    global _rembg_session
    if _rembg_session is None:
        with _rembg_lock:
            if _rembg_session is None:
                logger.info("Initializing rembg session (u2netp)")
                _rembg_session = rembg.new_session("u2netp")
    return _rembg_session


def _has_meaningful_alpha(image: Image.Image) -> bool:
    if image.mode != "RGBA":
        return False
    min_alpha, max_alpha = image.getextrema()[3]
    return min_alpha < 250 and max_alpha > 10


def remove_background(image: Image.Image) -> Image.Image:
    # Apply EXIF orientation so rotated phone photos stay upright.
    image = ImageOps.exif_transpose(image)

    if image.mode == "RGBA":
        min_alpha, max_alpha = image.getextrema()[3]
        if max_alpha <= 15:
            raise NoObjectDetectedError(
                "No clear foreground object was detected in this image."
            )

    if _has_meaningful_alpha(image):
        rgba = image.convert("RGBA")
    else:
        rgb = image.convert("RGB")
        rgba = rembg.remove(rgb, session=_get_rembg_session()).convert("RGBA")

    alpha = np.asarray(rgba)[..., 3]
    fg_mask = alpha > 15
    fg_ratio = float(np.count_nonzero(fg_mask)) / float(alpha.size)
    if fg_ratio < 0.005:
        raise NoObjectDetectedError(
            "No clear foreground object was detected in this image."
        )

    ys, xs = np.where(fg_mask)
    if (ys.max() - ys.min()) < 8 or (xs.max() - xs.min()) < 8:
        raise NoObjectDetectedError(
            "Detected object is too small to reconstruct."
        )

    return rgba


def composite_and_resize(
    rgba: Image.Image,
    foreground_ratio: float = 0.85,
) -> Image.Image:
    arr = np.asarray(rgba)
    ys, xs = np.where(arr[..., 3] > 15)
    if len(ys) == 0 or len(xs) == 0:
        raise NoObjectDetectedError(
            "No clear foreground object was detected in this image."
        )

    fg = arr[ys.min() : ys.max() + 1, xs.min() : xs.max() + 1]
    side = max(fg.shape[0], fg.shape[1])
    ph0 = (side - fg.shape[0]) // 2
    pw0 = (side - fg.shape[1]) // 2
    ph1 = side - fg.shape[0] - ph0
    pw1 = side - fg.shape[1] - pw0
    square = np.pad(fg, ((ph0, ph1), (pw0, pw1), (0, 0)), mode="constant", constant_values=0)

    target_size = max(side, int(round(side / foreground_ratio)))
    pad_h0 = (target_size - side) // 2
    pad_w0 = (target_size - side) // 2
    pad_h1 = target_size - side - pad_h0
    pad_w1 = target_size - side - pad_w0
    padded = np.pad(
        square,
        ((pad_h0, pad_h1), (pad_w0, pad_w1), (0, 0)),
        mode="constant",
        constant_values=0,
    )

    # Composite onto 50% neutral gray as expected by TripoSR.
    norm = padded.astype(np.float32) / 255.0
    alpha = norm[:, :, 3:4]
    rgb = norm[:, :, :3] * alpha + (1.0 - alpha) * 0.5
    return Image.fromarray((rgb * 255.0).clip(0, 255).astype(np.uint8), mode="RGB")


def prepare_foreground(
    image: Image.Image,
    foreground_ratio: float = 0.85,
) -> tuple[Image.Image, Image.Image]:
    rgba = remove_background(image)
    composited = composite_and_resize(rgba, foreground_ratio=foreground_ratio)
    return rgba, composited
