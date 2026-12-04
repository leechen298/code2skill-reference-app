import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parents[1]


def _default_db_url() -> str:
    return f"sqlite:///{BASE_DIR / 'data' / 'app.db'}"


DATABASE_URL = os.environ.get("DATABASE_URL", _default_db_url())
APP_ENV = os.environ.get("APP_ENV", "development")


def _parse_cors_origins(raw: str | None) -> list[str]:
    if raw is None:
        return ["http://localhost:5173"]
    parts = [p.strip() for p in raw.split(",")]
    return [p for p in parts if p]


CORS_ORIGINS = _parse_cors_origins(os.environ.get("CORS_ORIGINS"))

SEED_VERSION = 1
SEED_UPDATED_AT = "2026-09-13T00:00:00Z"
ACTOR = "demo-user"