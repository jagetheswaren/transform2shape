from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.routes import IpRateLimiter, router
from app.config import get_settings
from app.services.job_store import JobStore
from app.services.worker import JobWorker
from app.utils.logging import get_logger, setup_logging
from app.utils.validation import ApiError

settings = get_settings()
setup_logging(settings.log_level)
logger = get_logger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    jobs_dir = settings.storage_dir / "jobs"
    job_store = JobStore(jobs_dir=jobs_dir)
    pipeline_fn = getattr(app.state, "test_pipeline_fn", None)
    worker = JobWorker(job_store=job_store, settings=settings, pipeline_fn=pipeline_fn)
    worker.start()

    app.state.job_store = job_store
    app.state.job_worker = worker
    app.state.rate_limiter = IpRateLimiter(settings.rate_limit_per_hour)
    logger.info("Transform2Shape backend started (version=%s)", settings.app_version)
    yield
    worker.stop()
    logger.info("Transform2Shape backend stopped")


app = FastAPI(
    title="Transform2Shape API",
    version=settings.app_version,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(ApiError)
async def api_error_handler(_request: Request, exc: ApiError) -> JSONResponse:
    headers = {}
    if exc.retry_after is not None:
        headers["Retry-After"] = str(exc.retry_after)
    return JSONResponse(
        status_code=exc.status_code,
        content={"error": {"code": exc.code, "message": exc.message}},
        headers=headers,
    )


@app.exception_handler(RequestValidationError)
async def validation_error_handler(_request: Request, exc: RequestValidationError) -> JSONResponse:
    first = exc.errors()[0]["msg"] if exc.errors() else "Invalid request."
    return JSONResponse(
        status_code=400,
        content={"error": {"code": "BAD_REQUEST", "message": first}},
    )


@app.exception_handler(HTTPException)
async def http_exception_handler(_request: Request, exc: HTTPException) -> JSONResponse:
    return JSONResponse(
        status_code=exc.status_code,
        content={"error": {"code": f"HTTP_{exc.status_code}", "message": str(exc.detail)}},
    )


@app.exception_handler(Exception)
async def unhandled_exception_handler(_request: Request, exc: Exception) -> JSONResponse:
    logger.exception("Unhandled error: %s", exc)
    return JSONResponse(
        status_code=500,
        content={"error": {"code": "INTERNAL_ERROR", "message": "Internal server error."}},
    )


app.include_router(router)
