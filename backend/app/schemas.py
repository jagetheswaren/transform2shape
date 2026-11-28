from enum import Enum
from pydantic import BaseModel, Field


class JobStatus(str, Enum):
    QUEUED = "queued"
    PROCESSING = "processing"
    DONE = "done"
    FAILED = "failed"
    CANCELLED = "cancelled"


class PresetOption(str, Enum):
    AUTO = "auto"
    FAST = "fast"
    BALANCED = "balanced"
    HIGH = "high"


class CheckStatus(str, Enum):
    OK = "ok"
    WARN = "warn"
    FAIL = "fail"


class PrecheckItem(BaseModel):
    name: str
    status: CheckStatus
    message: str
    value: float | int | str


class PrecheckResponse(BaseModel):
    score: int
    verdict: str
    checks: list[PrecheckItem]
    duration_ms: float


class HealthResponse(BaseModel):
    status: str
    version: str
    model_loaded: bool = False
    device: str = "cpu"


class JobCreateResponse(BaseModel):
    job_id: str
    status: JobStatus


class MeshStats(BaseModel):
    vertices: int
    faces: int
    is_watertight: bool
    bounds: list[float]


class JobFiles(BaseModel):
    glb_bytes: int
    obj_bytes: int
    stl_bytes: int
    overhang_bytes: int = 0


class QualityReport(BaseModel):
    components_before: int
    components_after: int
    watertight_before: bool
    watertight_after: bool
    holes_filled: int
    faces_before: int
    faces_after: int
    size_mm: list[float]
    volume_cm3: float | None = None
    overhang_percent: float = 0.0
    print_ready: bool
    notes: list[str] = Field(default_factory=list)


class JobStatusResponse(BaseModel):
    job_id: str
    status: JobStatus
    stage: str
    progress: int
    queue_position: int = 0
    has_preview: bool = False
    preset_used: str | None = None
    notes: list[str] = Field(default_factory=list)
    error: str | None = None
    stats: MeshStats | None = None
    files: JobFiles | None = None
    report: QualityReport | None = None


class JobCancelResponse(BaseModel):
    job_id: str
    status: JobStatus


class ErrorDetail(BaseModel):
    code: str
    message: str


class ErrorResponse(BaseModel):
    error: ErrorDetail
