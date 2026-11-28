import os
from dataclasses import dataclass
from pathlib import Path


def _load_dotenv(env_path: Path) -> None:
    if not env_path.exists():
        return
    for raw_line in env_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.partition("=")
        key = key.strip()
        value = value.strip().strip('"').strip("'")
        os.environ.setdefault(key, value)


BASE_DIR = Path(__file__).resolve().parent.parent
_load_dotenv(BASE_DIR / ".env")


@dataclass(frozen=True)
class Settings:
    app_host: str = os.getenv("APP_HOST", "0.0.0.0")
    app_port: int = int(os.getenv("APP_PORT", "8000"))
    base_url: str = os.getenv("BASE_URL", "http://localhost:8000").rstrip("/")
    database_path: Path = Path(os.getenv("DATABASE_PATH", str(BASE_DIR / "data" / "slideshow.db")))
    upload_dir: Path = Path(os.getenv("UPLOAD_DIR", str(BASE_DIR / "data" / "uploads")))
    max_file_size_bytes: int = int(os.getenv("MAX_FILE_SIZE_MB", "10")) * 1024 * 1024
    max_files_per_upload: int = int(os.getenv("MAX_FILES_PER_UPLOAD", "5"))
    allowed_mime_types: tuple[str, ...] = tuple(
        m.strip()
        for m in os.getenv("ALLOWED_MIME_TYPES", "image/jpeg,image/png,image/webp").split(",")
        if m.strip()
    )
    upload_rate_limit_per_minute: int = int(os.getenv("UPLOAD_RATE_LIMIT_PER_MINUTE", "20"))
    slide_duration_seconds: int = int(os.getenv("SLIDE_DURATION_SECONDS", "8"))
    max_returning_history_slides: int = int(os.getenv("MAX_RETURNING_HISTORY_SLIDES", "10"))
    idle_refresh_seconds: int = int(os.getenv("IDLE_REFRESH_SECONDS", "30"))
    visitor_token_pepper: str = os.getenv("VISITOR_TOKEN_PEPPER", "dev-local-pepper-change-in-prod")


settings = Settings()
