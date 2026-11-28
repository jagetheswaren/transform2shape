import time

import numpy as np
from PIL import Image, ImageOps
from scipy import ndimage

from app.config import Settings
from app.schemas import CheckStatus, PrecheckItem, PrecheckResponse
from app.services.background import NoObjectDetectedError, remove_background


def _laplacian_variance(gray_img: Image.Image) -> float:
    # Analyze a center region at native resolution up to 512px so downsampling does not mask blur.
    w, h = gray_img.size
    if max(w, h) > 512:
        cx, cy = w // 2, h // 2
        half = 256
        crop = gray_img.crop((max(0, cx - half), max(0, cy - half), min(w, cx + half), min(h, cy + half)))
    else:
        crop = gray_img
    arr = np.asarray(crop, dtype=np.float32)
    if arr.shape[0] < 3 or arr.shape[1] < 3:
        return 0.0
    lap = (
        arr[1:-1, :-2]
        + arr[1:-1, 2:]
        + arr[:-2, 1:-1]
        + arr[2:, 1:-1]
        - 4.0 * arr[1:-1, 1:-1]
    )
    return float(np.var(lap))


def run_photo_coach(image: Image.Image, settings: Settings) -> PrecheckResponse:
    t0 = time.perf_counter()
    img = ImageOps.exif_transpose(image)
    width, height = img.size
    short_side = min(width, height)

    checks: list[PrecheckItem] = []
    score = 100

    if short_side < settings.precheck_min_side:
        score -= 15
        checks.append(
            PrecheckItem(
                name="resolution",
                status=CheckStatus.WARN,
                message=f"Photo is small ({width}x{height}). Use at least {settings.precheck_min_side} px on the short side.",
                value=short_side,
            )
        )
    else:
        checks.append(
            PrecheckItem(
                name="resolution",
                status=CheckStatus.OK,
                message=f"Resolution looks good ({width}x{height}).",
                value=short_side,
            )
        )

    # Composite transparent PNGs onto neutral gray before measuring blur/brightness so alpha=0 doesn't bias luma.
    if img.mode == "RGBA":
        bg = Image.new("RGBA", img.size, (128, 128, 128, 255))
        luma_img = Image.alpha_composite(bg, img).convert("L")
    else:
        luma_img = img.convert("L")

    gray_arr = np.asarray(luma_img, dtype=np.float32)
    blur_var = round(_laplacian_variance(luma_img), 1)
    mean_luma = round(float(np.mean(gray_arr)), 1)
    std_luma = round(float(np.std(gray_arr)), 1)

    if blur_var < settings.precheck_blur_min:
        score -= 25
        checks.append(
            PrecheckItem(
                name="blur",
                status=CheckStatus.WARN,
                message="Photo looks blurry. Hold the camera steady or use sharper focus.",
                value=blur_var,
            )
        )
    else:
        checks.append(
            PrecheckItem(
                name="blur",
                status=CheckStatus.OK,
                message="Sharpness looks good.",
                value=blur_var,
            )
        )

    if mean_luma < settings.precheck_brightness_min:
        score -= 15
        checks.append(
            PrecheckItem(
                name="brightness",
                status=CheckStatus.WARN,
                message="Photo is too dark. Add even lighting so edges stay clear.",
                value=mean_luma,
            )
        )
    elif mean_luma > settings.precheck_brightness_max or std_luma < settings.precheck_contrast_min:
        score -= 15
        checks.append(
            PrecheckItem(
                name="brightness",
                status=CheckStatus.WARN,
                message="Photo is overexposed or low contrast. Avoid washed-out highlights.",
                value=mean_luma,
            )
        )
    else:
        checks.append(
            PrecheckItem(
                name="brightness",
                status=CheckStatus.OK,
                message="Lighting and contrast look balanced.",
                value=mean_luma,
            )
        )

    try:
        rgba = remove_background(img)
        alpha = np.asarray(rgba)[..., 3] > 15
        fill = float(np.count_nonzero(alpha)) / float(alpha.size)

        if fill < settings.precheck_fill_min:
            score -= 20
            checks.append(
                PrecheckItem(
                    name="object_fill",
                    status=CheckStatus.WARN,
                    message="Object is small in the frame. Move closer for better detail.",
                    value=round(fill, 3),
                )
            )
        elif fill > settings.precheck_fill_max:
            score -= 20
            checks.append(
                PrecheckItem(
                    name="object_fill",
                    status=CheckStatus.WARN,
                    message="No clear background separation (object fills almost the whole image).",
                    value=round(fill, 3),
                )
            )
        else:
            checks.append(
                PrecheckItem(
                    name="object_fill",
                    status=CheckStatus.OK,
                    message="Object framing looks good.",
                    value=round(fill, 3),
                )
            )

        top = float(np.mean(alpha[0, :])) > 0.03
        bottom = float(np.mean(alpha[-1, :])) > 0.03
        left = float(np.mean(alpha[:, 0])) > 0.03
        right = float(np.mean(alpha[:, -1])) > 0.03
        touched_edges = int(top) + int(bottom) + int(left) + int(right)
        if touched_edges >= 1:
            score -= 15
            checks.append(
                PrecheckItem(
                    name="cropped",
                    status=CheckStatus.WARN,
                    message="Part of the object touches the image border and may be cut off.",
                    value=touched_edges,
                )
            )
        else:
            checks.append(
                PrecheckItem(
                    name="cropped",
                    status=CheckStatus.OK,
                    message="Object sits cleanly inside the frame.",
                    value=0,
                )
            )

        labeled, num_features = ndimage.label(alpha)
        min_island_px = max(25, int(alpha.size * 0.005))
        significant = 0
        if num_features > 0:
            counts = np.bincount(labeled.ravel())[1:]
            significant = int(np.sum(counts >= min_island_px))

        if significant > 1:
            score -= 15
            checks.append(
                PrecheckItem(
                    name="clutter",
                    status=CheckStatus.WARN,
                    message=f"Found {significant} separate regions. One isolated object works best.",
                    value=significant,
                )
            )
        else:
            checks.append(
                PrecheckItem(
                    name="clutter",
                    status=CheckStatus.OK,
                    message="Single main object detected.",
                    value=max(1, significant),
                )
            )
    except NoObjectDetectedError:
        score = 0
        checks.append(
            PrecheckItem(
                name="object_fill",
                status=CheckStatus.FAIL,
                message="No clear foreground object was detected.",
                value=0.0,
            )
        )

    score = max(0, min(100, score))
    has_fail = any(c.status == CheckStatus.FAIL for c in checks)
    if has_fail or score < 40:
        verdict = "fail"
    elif score < 80:
        verdict = "warn"
    else:
        verdict = "good"

    duration_ms = round((time.perf_counter() - t0) * 1000.0, 1)
    return PrecheckResponse(
        score=score,
        verdict=verdict,
        checks=checks,
        duration_ms=duration_ms,
    )
