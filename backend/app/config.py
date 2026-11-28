from pathlib import Path
from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_version: str = "0.2.0"
    allowed_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    storage_dir: Path = Path("./storage")
    max_upload_mb: int = 10
    min_image_dim: int = 64
    max_image_dim: int = 8000
    log_level: str = "INFO"

    # AI pipeline settings (defaults tuned for 4 GB VRAM GPUs)
    model_id: str = "stabilityai/TripoSR"
    mc_resolution: int = 128
    chunk_size: int = 4096
    foreground_ratio: float = 0.85
    default_height_mm: float = 100.0
    vram_balanced_min_mb: int = 2100
    vram_high_min_mb: int = 3800

    # Photo Coach thresholds
    precheck_min_side: int = 512
    precheck_blur_min: float = 40.0
    precheck_brightness_min: float = 35.0
    precheck_brightness_max: float = 225.0
    precheck_contrast_min: float = 18.0
    precheck_fill_min: float = 0.08
    precheck_fill_max: float = 0.92
    precheck_max_fragments: int = 3

    # Worker, cleanup, and rate-limit settings
    job_timeout_seconds: int = 180
    job_ttl_seconds: int = 3600
    rate_limit_per_hour: int = 10
    max_queue_size: int = 20

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def max_upload_bytes(self) -> int:
        return self.max_upload_mb * 1024 * 1024

    @property
    def cors_origins(self) -> list[str]:
        return [o.strip() for o in self.allowed_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
