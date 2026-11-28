from collections import deque
from pathlib import Path
import threading
import time
from typing import Callable

from PIL import Image

from app.config import Settings
from app.schemas import JobStatus
from app.services.background import NoObjectDetectedError, prepare_foreground
from app.services.job_store import JobStore
from app.services.mesh_doctor import run_mesh_doctor
from app.services.mesh_export import export_mesh, mesh_stats
from app.services.reconstruct import (
    ModelLoadError,
    ReconstructionOOMError,
    image_to_mesh,
    resolve_preset,
)
from app.utils.logging import get_logger

logger = get_logger(__name__)


class JobWorker:
    def __init__(
        self,
        job_store: JobStore,
        settings: Settings,
        pipeline_fn: Callable[[str, threading.Event], None] | None = None,
    ) -> None:
        self._store = job_store
        self._settings = settings
        self._custom_pipeline = pipeline_fn

        self._queue_lock = threading.Lock()
        self._pending: deque[str] = deque()
        self._active_job_id: str | None = None
        self._wake = threading.Condition(self._queue_lock)
        self._stop_event = threading.Event()
        self._cancel_flags: dict[str, threading.Event] = {}

        self._worker_thread = threading.Thread(target=self._worker_loop, daemon=True)
        self._cleanup_thread = threading.Thread(target=self._cleanup_loop, daemon=True)

    def start(self) -> None:
        self._worker_thread.start()
        self._cleanup_thread.start()
        logger.info("Background job worker started")

    def stop(self) -> None:
        self._stop_event.set()
        with self._wake:
            self._wake.notify_all()
        self._worker_thread.join(timeout=3.0)
        self._cleanup_thread.join(timeout=1.0)
        logger.info("Background job worker stopped")

    def enqueue(self, job_id: str) -> bool:
        with self._wake:
            if len(self._pending) >= self._settings.max_queue_size:
                return False
            self._cancel_flags[job_id] = threading.Event()
            self._pending.append(job_id)
            self._wake.notify()
            return True

    def cancel(self, job_id: str) -> None:
        with self._queue_lock:
            flag = self._cancel_flags.get(job_id)
            if flag is not None:
                flag.set()
            if job_id in self._pending:
                self._pending.remove(job_id)

    def queue_position(self, job_id: str) -> int:
        with self._queue_lock:
            if self._active_job_id == job_id:
                return 0
            try:
                return list(self._pending).index(job_id) + 1
            except ValueError:
                return 0

    def _is_aborted(self, job_id: str, aborted_event: threading.Event) -> bool:
        if aborted_event.is_set() or self._stop_event.is_set():
            return True
        record = self._store.get(job_id)
        return record is None or record.status == JobStatus.CANCELLED

    def _worker_loop(self) -> None:
        while not self._stop_event.is_set():
            with self._wake:
                while not self._pending and not self._stop_event.is_set():
                    self._wake.wait(timeout=1.0)
                if self._stop_event.is_set():
                    break
                job_id = self._pending.popleft()
                self._active_job_id = job_id
                aborted_event = self._cancel_flags.setdefault(job_id, threading.Event())

            try:
                self._process_job(job_id, aborted_event)
            finally:
                with self._queue_lock:
                    self._active_job_id = None
                    self._cancel_flags.pop(job_id, None)

    def _cleanup_loop(self) -> None:
        while not self._stop_event.wait(timeout=300.0):
            try:
                self._store.cleanup_expired(self._settings.job_ttl_seconds)
            except Exception as exc:
                logger.warning("Cleanup loop error: %s", exc)

    def _process_job(self, job_id: str, aborted_event: threading.Event) -> None:
        if self._is_aborted(job_id, aborted_event):
            return

        timed_out = threading.Event()

        def on_timeout() -> None:
            timed_out.set()
            aborted_event.set()
            record = self._store.get(job_id)
            if record and record.status in (JobStatus.QUEUED, JobStatus.PROCESSING):
                self._store.update(
                    job_id,
                    status=JobStatus.FAILED,
                    stage="failed",
                    error=f"Processing timed out after {self._settings.job_timeout_seconds} seconds.",
                )
                logger.warning("Job %s timed out", job_id)

        timer = threading.Timer(float(self._settings.job_timeout_seconds), on_timeout)
        timer.daemon = True
        timer.start()
        t_start = time.perf_counter()

        try:
            if self._custom_pipeline is not None:
                self._custom_pipeline(job_id, aborted_event)
            else:
                self._run_real_pipeline(job_id, aborted_event)
            if not timed_out.is_set() and not self._is_aborted(job_id, aborted_event):
                logger.info("Job %s completed in %.2fs", job_id, time.perf_counter() - t_start)
        except (NoObjectDetectedError, ReconstructionOOMError, ModelLoadError) as exc:
            if not timed_out.is_set() and not self._is_aborted(job_id, aborted_event):
                logger.warning("Job %s failed: %s", job_id, exc)
                self._store.update(
                    job_id,
                    status=JobStatus.FAILED,
                    stage="failed",
                    error=str(exc),
                )
        except Exception as exc:
            if not timed_out.is_set() and not self._is_aborted(job_id, aborted_event):
                logger.exception("Job %s failed unexpectedly: %s", job_id, exc)
                self._store.update(
                    job_id,
                    status=JobStatus.FAILED,
                    stage="failed",
                    error="3D reconstruction failed unexpectedly. Please try another photo.",
                )
        finally:
            timer.cancel()

    def _run_real_pipeline(self, job_id: str, aborted_event: threading.Event) -> None:
        record = self._store.get(job_id)
        if record is None:
            return
        job_dir = self._store.job_dir(job_id)
        input_path = Path(record.input_path)

        # Stage 1: remove background (25%)
        self._store.update(
            job_id,
            status=JobStatus.PROCESSING,
            stage="removing_background",
            progress=25,
        )
        with Image.open(input_path) as img:
            _, cleaned_img = prepare_foreground(
                img,
                foreground_ratio=self._settings.foreground_ratio,
            )
        preview_path = job_dir / "preview.png"
        cleaned_img.save(preview_path)
        self._store.update(job_id, has_preview=True)

        if self._is_aborted(job_id, aborted_event):
            return

        # Stage 2: 3D reconstruction with VRAM guard (80%)
        mc_resolution, preset_used, preset_note = resolve_preset(record.preset, self._settings)
        notes: list[str] = [preset_note] if preset_note else []
        self._store.update(
            job_id,
            stage="reconstructing",
            progress=80,
            preset_used=preset_used,
            notes=notes,
        )
        raw_mesh = image_to_mesh(
            cleaned_img,
            mc_resolution=mc_resolution,
            chunk_size=self._settings.chunk_size,
            model_id=self._settings.model_id,
        )

        if self._is_aborted(job_id, aborted_event):
            return

        # Stage 3: Mesh Doctor cleanup & real-size scaling (90%)
        self._store.update(job_id, stage="cleaning_mesh", progress=90)
        viewer_mesh, print_mesh, report = run_mesh_doctor(
            raw_mesh,
            height_mm=record.height_mm,
            simplify_faces=record.simplify_faces,
        )
        if preset_note and preset_note not in report["notes"]:
            report["notes"] = [preset_note, *report["notes"]]
        stats = mesh_stats(viewer_mesh)

        if self._is_aborted(job_id, aborted_event):
            return

        # Stage 4: export (100%)
        files = export_mesh(viewer_mesh, job_dir, print_mesh=print_mesh)
        self._store.update(
            job_id,
            status=JobStatus.DONE,
            stage="exporting",
            progress=100,
            notes=report["notes"],
            stats=stats,
            files=files,
            report=report,
        )
