from io import BytesIO
from pathlib import Path
from PIL import Image, UnidentifiedImageError
from fastapi import UploadFile

ALLOWED_FORMATS = {
    "JPEG": ".jpg",
    "PNG": ".png",
    "WEBP": ".webp",
}


class ApiError(Exception):
    def __init__(
        self,
        status_code: int,
        code: str,
        message: str,
        retry_after: int | None = None,
    ) -> None:
        self.status_code = status_code
        self.code = code
        self.message = message
        self.retry_after = retry_after
        super().__init__(message)


async def read_and_validate_image(
    file: UploadFile,
    max_bytes: int,
    min_dim: int,
    max_dim: int,
) -> tuple[bytes, str, Image.Image]:
    chunks: list[bytes] = []
    total = 0
    chunk_size = 256 * 1024

    while True:
        chunk = await file.read(chunk_size)
        if not chunk:
            break
        total += len(chunk)
        if total > max_bytes:
            raise ApiError(
                status_code=413,
                code="FILE_TOO_LARGE",
                message=f"Image exceeds the {max_bytes // (1024 * 1024)} MB size limit.",
            )
        chunks.append(chunk)

    if total == 0:
        raise ApiError(status_code=400, code="EMPTY_FILE", message="Uploaded file is empty.")

    raw = b"".join(chunks)

    Image.MAX_IMAGE_PIXELS = max_dim * max_dim
    try:
        with Image.open(BytesIO(raw)) as img:
            img_format = img.format
            width, height = img.size
            img.verify()
        decoded = Image.open(BytesIO(raw))
        decoded.load()
    except (UnidentifiedImageError, Image.DecompressionBombError, OSError, SyntaxError):
        raise ApiError(
            status_code=400,
            code="INVALID_IMAGE",
            message="File is not a valid image. Please upload a JPG, PNG, or WEBP file.",
        )

    if img_format not in ALLOWED_FORMATS:
        raise ApiError(
            status_code=400,
            code="UNSUPPORTED_MEDIA_TYPE",
            message="Only JPG, PNG, and WEBP images are supported.",
        )

    if width < min_dim or height < min_dim or width > max_dim or height > max_dim:
        raise ApiError(
            status_code=400,
            code="INVALID_DIMENSIONS",
            message=f"Image dimensions must be between {min_dim}x{min_dim} and {max_dim}x{max_dim} pixels.",
        )

    return raw, ALLOWED_FORMATS[img_format], decoded


async def validate_and_save_upload(
    file: UploadFile,
    dest_dir: Path,
    job_id: str,
    max_bytes: int,
    min_dim: int,
    max_dim: int,
) -> Path:
    raw, ext, decoded = await read_and_validate_image(file, max_bytes, min_dim, max_dim)
    decoded.close()

    job_dir = dest_dir / job_id
    job_dir.mkdir(parents=True, exist_ok=True)
    saved_path = job_dir / f"input{ext}"
    saved_path.write_bytes(raw)
    return saved_path
