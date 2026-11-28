import asyncio
from collections import defaultdict, deque
import json
import threading
import time
import uuid

from fastapi import APIRouter, Depends, File, Form, Query, Request, UploadFile
from fastapi.responses import FileResponse, StreamingResponse

from app.config import Settings, get_settings
from app.schemas import (
    HealthResponse,
    JobCancelResponse,
    JobCreateResponse,
    JobFiles,
    JobStatus,
    JobStatusResponse,
    MeshStats,
    PrecheckResponse,
    PresetOption,
    QualityReport,
)
from app.services.job_store import JobStore
from app.services.precheck import run_photo_coach
from app.services.reconstruct import get_device, is_model_loaded
from app.services.worker import JobWorker
from app.utils.logging import get_logger
from app.utils.validation import ApiError, read_and_validate_image, validate_and_save_upload

logger = get_logger(__name__)
router = APIRouter(prefix="/api")

MODEL_MIME_TYPES = {
    "glb": "model/gltf-binary",
    "obj": "text/plain; charset=utf-8",
    "stl": "model/stl",
    "overhang": "model/gltf-binary",
}


class IpRateLimiter:
    def __init__(self, max_per_hour: int) -> None:
        self._max = max_per_hour
        self._lock = threading.Lock()
        self._hits: dict[str, deque[float]] = defaultdict(deque)

    def check_and_record(self, ip: str) -> int | None:
        if self._max <= 0:
            return None
        now = time.monotonic()
        window = 3600.0
        with self._lock:
            q = self._hits[ip]
            while q and (now - q[0]) >= window:
                q.popleft()
            if len(q) >= self._max:
                retry_after = max(1, int(window - (now - q[0])))
                return retry_after
            q.append(now)
            return None


def _client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        first = forwarded.split(",")[0].strip()
        if first:
            return first
    real_ip = request.headers.get("x-real-ip")
    if real_ip:
        return real_ip.strip()
    return request.client.host if request.client else "unknown"


def get_job_store(request: Request) -> JobStore:
    return request.app.state.job_store


def get_job_worker(request: Request) -> JobWorker:
    return request.app.state.job_worker


def get_rate_limiter(request: Request) -> IpRateLimiter:
    return request.app.state.rate_limiter


def _serialize_job(record, worker: JobWorker) -> JobStatusResponse:
    return JobStatusResponse(
        job_id=record.job_id,
        status=record.status,
        stage=record.stage,
        progress=record.progress,
        queue_position=worker.queue_position(record.job_id),
        has_preview=record.has_preview,
        preset_used=record.preset_used,
        notes=record.notes,
        error=record.error,
        stats=MeshStats(**record.stats) if record.stats else None,
        files=JobFiles(**record.files) if record.files else None,
        report=QualityReport(**record.report) if record.report else None,
    )


@router.get("/health", response_model=HealthResponse)
async def health(settings: Settings = Depends(get_settings)) -> HealthResponse:
    return HealthResponse(
        status="ok",
        version=settings.app_version,
        model_loaded=is_model_loaded(),
        device=get_device(),
    )


@router.post("/precheck", response_model=PrecheckResponse)
async def precheck_photo(
    file: UploadFile = File(...),
    settings: Settings = Depends(get_settings),
) -> PrecheckResponse:
    _raw, _ext, decoded = await read_and_validate_image(
        file=file,
        max_bytes=settings.max_upload_bytes,
        min_dim=settings.min_image_dim,
        max_dim=settings.max_image_dim,
    )
    try:
        return run_photo_coach(decoded, settings)
    finally:
        decoded.close()


@router.post("/jobs", response_model=JobCreateResponse, status_code=202)
async def create_job(
    request: Request,
    file: UploadFile = File(...),
    preset: PresetOption = Form(PresetOption.AUTO),
    height_mm: float = Form(100.0),
    simplify_faces: int | None = Form(None),
    settings: Settings = Depends(get_settings),
    job_store: JobStore = Depends(get_job_store),
    worker: JobWorker = Depends(get_job_worker),
    limiter: IpRateLimiter = Depends(get_rate_limiter),
) -> JobCreateResponse:
    if height_mm < 5.0 or height_mm > 2000.0:
        raise ApiError(
            status_code=400,
            code="INVALID_HEIGHT",
            message="Target height must be between 5 mm and 2000 mm.",
        )

    if simplify_faces is not None and (simplify_faces < 200 or simplify_faces > 500000):
        raise ApiError(
            status_code=400,
            code="INVALID_SIMPLIFY_FACES",
            message="Target simplify face count must be between 200 and 500,000.",
        )

    retry_after = limiter.check_and_record(_client_ip(request))
    if retry_after is not None:
        raise ApiError(
            status_code=429,
            code="RATE_LIMITED",
            message="Too many generation requests. Please wait before trying again.",
            retry_after=retry_after,
        )

    job_id = str(uuid.uuid4())
    saved_path = await validate_and_save_upload(
        file=file,
        dest_dir=settings.storage_dir / "jobs",
        job_id=job_id,
        max_bytes=settings.max_upload_bytes,
        min_dim=settings.min_image_dim,
        max_dim=settings.max_image_dim,
    )

    job_store.create(
        job_id=job_id,
        input_path=saved_path,
        preset=preset.value,
        height_mm=height_mm,
        simplify_faces=simplify_faces,
    )
    if not worker.enqueue(job_id):
        job_store.update(
            job_id,
            status=JobStatus.FAILED,
            stage="failed",
            error="Processing queue is full.",
        )
        raise ApiError(
            status_code=503,
            code="SERVER_BUSY",
            message="The processing queue is currently full. Please try again shortly.",
            retry_after=30,
        )

    logger.info("Queued job %s (preset=%s height_mm=%.1f)", job_id, preset.value, height_mm)
    return JobCreateResponse(job_id=job_id, status=JobStatus.QUEUED)


@router.get("/jobs/{job_id}", response_model=JobStatusResponse)
async def get_job(
    job_id: str,
    job_store: JobStore = Depends(get_job_store),
    worker: JobWorker = Depends(get_job_worker),
) -> JobStatusResponse:
    record = job_store.get(job_id)
    if record is None:
        raise ApiError(status_code=404, code="JOB_NOT_FOUND", message="Job not found or expired.")
    return _serialize_job(record, worker)


@router.get("/jobs/{job_id}/events")
async def job_events(
    job_id: str,
    request: Request,
    job_store: JobStore = Depends(get_job_store),
    worker: JobWorker = Depends(get_job_worker),
) -> StreamingResponse:
    async def event_stream():
        last_payload: str | None = None
        while True:
            if await request.is_disconnected():
                return
            record = job_store.get(job_id)
            if record is None:
                yield "event: gone\ndata: {}\n\n"
                return
            payload = json.dumps(_serialize_job(record, worker).model_dump(mode="json"))
            if payload != last_payload:
                yield f"data: {payload}\n\n"
                last_payload = payload
            if record.status in (JobStatus.DONE, JobStatus.FAILED, JobStatus.CANCELLED):
                return
            await asyncio.sleep(0.4)

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@router.get("/jobs/{job_id}/preview")
async def get_job_preview(
    job_id: str,
    job_store: JobStore = Depends(get_job_store),
) -> FileResponse:
    record = job_store.get(job_id)
    if record is None:
        raise ApiError(status_code=404, code="JOB_NOT_FOUND", message="Job not found or expired.")

    preview_path = job_store.job_dir(job_id) / "preview.png"
    if not preview_path.exists():
        raise ApiError(status_code=404, code="PREVIEW_NOT_READY", message="Cleaned preview image is not ready yet.")

    return FileResponse(path=preview_path, media_type="image/png")


@router.get("/jobs/{job_id}/report", response_model=QualityReport)
async def get_job_report(
    job_id: str,
    job_store: JobStore = Depends(get_job_store),
) -> QualityReport:
    record = job_store.get(job_id)
    if record is None:
        raise ApiError(status_code=404, code="JOB_NOT_FOUND", message="Job not found or expired.")
    if record.status != JobStatus.DONE or record.report is None:
        raise ApiError(status_code=409, code="REPORT_NOT_READY", message="Quality report is not ready yet.")
    return QualityReport(**record.report)


@router.get("/jobs/{job_id}/model")
async def download_model(
    job_id: str,
    format: str = Query(..., description="Export format: glb, obj, stl, or overhang"),
    job_store: JobStore = Depends(get_job_store),
) -> FileResponse:
    fmt = format.lower().strip()
    if fmt not in MODEL_MIME_TYPES:
        raise ApiError(
            status_code=400,
            code="INVALID_FORMAT",
            message="Unsupported format. Choose glb, obj, stl, or overhang.",
        )

    record = job_store.get(job_id)
    if record is None:
        raise ApiError(status_code=404, code="JOB_NOT_FOUND", message="Job not found or expired.")
    if record.status != JobStatus.DONE:
        raise ApiError(
            status_code=409,
            code="MODEL_NOT_READY",
            message="3D model is not ready for download yet.",
        )

    filename_on_disk = "overhang.glb" if fmt == "overhang" else f"model.{fmt}"
    download_ext = "glb" if fmt == "overhang" else fmt
    model_path = job_store.job_dir(job_id) / filename_on_disk
    if not model_path.exists():
        raise ApiError(status_code=404, code="MODEL_MISSING", message="Exported model file is missing.")

    return FileResponse(
        path=model_path,
        media_type=MODEL_MIME_TYPES[fmt],
        filename=f"transform2shape-{job_id[:8]}.{download_ext}",
    )


@router.delete("/jobs/{job_id}", response_model=JobCancelResponse)
async def cancel_job(
    job_id: str,
    job_store: JobStore = Depends(get_job_store),
    worker: JobWorker = Depends(get_job_worker),
) -> JobCancelResponse:
    record, cancelled = job_store.cancel(job_id)
    if record is None:
        raise ApiError(status_code=404, code="JOB_NOT_FOUND", message="Job not found.")
    if not cancelled:
        raise ApiError(
            status_code=409,
            code="JOB_ALREADY_FINISHED",
            message=f"Job is already {record.status.value} and cannot be cancelled.",
        )

    worker.cancel(job_id)
    logger.info("Cancelled job %s", job_id)
    return JobCancelResponse(job_id=record.job_id, status=record.status)
