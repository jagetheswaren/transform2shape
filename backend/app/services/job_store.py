from dataclasses import dataclass, asdict, field
from datetime import datetime, timezone
import json
from pathlib import Path
import shutil
import threading

from app.schemas import JobStatus
from app.utils.logging import get_logger

logger = get_logger(__name__)


@dataclass
class JobRecord:
    job_id: str
    status: JobStatus
    stage: str
    progress: int
    input_path: str
    created_at: str
    updated_at: str
    preset: str = "auto"
    height_mm: float = 100.0
    simplify_faces: int | None = None
    preset_used: str | None = None
    notes: list[str] = field(default_factory=list)
    has_preview: bool = False
    error: str | None = None
    stats: dict | None = None
    files: dict | None = None
    report: dict | None = None

    def to_dict(self) -> dict:
        data = asdict(self)
        data["status"] = self.status.value
        return data

    @classmethod
    def from_dict(cls, data: dict) -> "JobRecord":
        return cls(
            job_id=data["job_id"],
            status=JobStatus(data["status"]),
            stage=data["stage"],
            progress=int(data["progress"]),
            input_path=data["input_path"],
            created_at=data["created_at"],
            updated_at=data["updated_at"],
            preset=data.get("preset", "auto"),
            height_mm=float(data.get("height_mm", 100.0)),
            simplify_faces=data.get("simplify_faces"),
            preset_used=data.get("preset_used"),
            notes=list(data.get("notes", [])),
            has_preview=bool(data.get("has_preview", False)),
            error=data.get("error"),
            stats=data.get("stats"),
            files=data.get("files"),
            report=data.get("report"),
        )


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


class JobStore:
    def __init__(self, jobs_dir: Path) -> None:
        self._jobs_dir = jobs_dir
        self._jobs_dir.mkdir(parents=True, exist_ok=True)
        self._lock = threading.Lock()
        self._jobs: dict[str, JobRecord] = {}
        self._load_from_disk()

    def job_dir(self, job_id: str) -> Path:
        return self._jobs_dir / job_id

    def _job_file(self, job_id: str) -> Path:
        return self.job_dir(job_id) / "job.json"

    def _load_from_disk(self) -> None:
        loaded = 0
        for job_file in self._jobs_dir.glob("*/job.json"):
            try:
                raw = json.loads(job_file.read_text(encoding="utf-8"))
                record = JobRecord.from_dict(raw)
                if record.status in (JobStatus.QUEUED, JobStatus.PROCESSING):
                    record.status = JobStatus.FAILED
                    record.stage = "failed"
                    record.error = "Server restarted before processing completed."
                    self._write_disk(record)
                self._jobs[record.job_id] = record
                loaded += 1
            except (OSError, ValueError, KeyError) as exc:
                logger.warning("Skipping corrupt job file %s: %s", job_file, exc)
        if loaded:
            logger.info("Loaded %d existing job(s) from disk", loaded)

    def _write_disk(self, record: JobRecord) -> None:
        path = self._job_file(record.job_id)
        path.parent.mkdir(parents=True, exist_ok=True)
        tmp_path = path.with_suffix(".tmp")
        tmp_path.write_text(json.dumps(record.to_dict(), indent=2), encoding="utf-8")
        tmp_path.replace(path)

    def create(
        self,
        job_id: str,
        input_path: Path,
        *,
        preset: str = "auto",
        height_mm: float = 100.0,
        simplify_faces: int | None = None,
    ) -> JobRecord:
        now = _utc_now()
        record = JobRecord(
            job_id=job_id,
            status=JobStatus.QUEUED,
            stage="validating",
            progress=5,
            input_path=str(input_path),
            created_at=now,
            updated_at=now,
            preset=preset,
            height_mm=height_mm,
            simplify_faces=simplify_faces,
        )
        with self._lock:
            self._jobs[job_id] = record
            self._write_disk(record)
        return record

    def get(self, job_id: str) -> JobRecord | None:
        with self._lock:
            record = self._jobs.get(job_id)
            return JobRecord(**record.__dict__) if record else None

    def update(
        self,
        job_id: str,
        *,
        status: JobStatus | None = None,
        stage: str | None = None,
        progress: int | None = None,
        preset_used: str | None = None,
        notes: list[str] | None = None,
        has_preview: bool | None = None,
        error: str | None = None,
        stats: dict | None = None,
        files: dict | None = None,
        report: dict | None = None,
    ) -> JobRecord | None:
        with self._lock:
            record = self._jobs.get(job_id)
            if record is None:
                return None
            if status is not None:
                record.status = status
            if stage is not None:
                record.stage = stage
            if progress is not None:
                record.progress = progress
            if preset_used is not None:
                record.preset_used = preset_used
            if notes is not None:
                record.notes = notes
            if has_preview is not None:
                record.has_preview = has_preview
            if error is not None:
                record.error = error
            if stats is not None:
                record.stats = stats
            if files is not None:
                record.files = files
            if report is not None:
                record.report = report
            record.updated_at = _utc_now()
            self._write_disk(record)
            return JobRecord(**record.__dict__)

    def cancel(self, job_id: str) -> tuple[JobRecord | None, bool]:
        with self._lock:
            record = self._jobs.get(job_id)
            if record is None:
                return None, False
            if record.status in (JobStatus.DONE, JobStatus.FAILED):
                return JobRecord(**record.__dict__), False
            if record.status == JobStatus.CANCELLED:
                return JobRecord(**record.__dict__), True
            record.status = JobStatus.CANCELLED
            record.stage = "cancelled"
            record.updated_at = _utc_now()
            self._write_disk(record)
            return JobRecord(**record.__dict__), True

    def cleanup_expired(self, ttl_seconds: int) -> int:
        cutoff = datetime.now(timezone.utc).timestamp() - ttl_seconds
        expired_ids: list[str] = []
        with self._lock:
            for job_id, record in self._jobs.items():
                if record.status in (JobStatus.QUEUED, JobStatus.PROCESSING):
                    continue
                try:
                    updated_ts = datetime.fromisoformat(record.updated_at).timestamp()
                except ValueError:
                    updated_ts = 0.0
                if updated_ts < cutoff:
                    expired_ids.append(job_id)

            for job_id in expired_ids:
                self._jobs.pop(job_id, None)
                shutil.rmtree(self.job_dir(job_id), ignore_errors=True)

        if expired_ids:
            logger.info("Cleaned up %d expired job(s)", len(expired_ids))
        return len(expired_ids)
