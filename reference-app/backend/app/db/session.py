import os
from pathlib import Path

from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.config import DATABASE_URL


def _ensure_db_parent(database_url: str) -> None:
    if not database_url.startswith("sqlite:///"):
        return
    path = database_url.replace("sqlite:///", "", 1)
    parent = os.path.dirname(path)
    if parent:
        os.makedirs(parent, exist_ok=True)


_ensure_db_parent(DATABASE_URL)

_is_sqlite = DATABASE_URL.startswith("sqlite")
_connect_args: dict = {}
_pool_kwargs: dict = {}
if _is_sqlite:
    _connect_args = {"check_same_thread": False}
if DATABASE_URL == "sqlite:///:memory:":
    _pool_kwargs = {"poolclass": StaticPool}

engine = create_engine(DATABASE_URL, connect_args=_connect_args, **_pool_kwargs)

if _is_sqlite:

    @event.listens_for(engine, "connect")
    def _set_sqlite_pragma(dbapi_connection, connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.execute("PRAGMA journal_mode=WAL")
        cursor.close()


SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


def get_db():
    db: Session = SessionLocal()
    try:
        yield db
    finally:
        db.close()