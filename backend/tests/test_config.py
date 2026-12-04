import importlib
import os

import app.config as config


def _reload_config():
    return importlib.reload(config)


def test_cors_origins_default():
    old = os.environ.get("CORS_ORIGINS")
    os.environ.pop("CORS_ORIGINS", None)
    try:
        cfg = _reload_config()
        assert cfg.CORS_ORIGINS == ["http://localhost:5173"]
    finally:
        if old is not None:
            os.environ["CORS_ORIGINS"] = old
        else:
            os.environ.pop("CORS_ORIGINS", None)


def test_cors_origins_from_env(monkeypatch):
    monkeypatch.setenv(
        "CORS_ORIGINS", "http://localhost:15173, http://localhost:5173, "
    )
    cfg = _reload_config()
    assert cfg.CORS_ORIGINS == [
        "http://localhost:15173",
        "http://localhost:5173",
    ]


def test_cors_origins_single_value(monkeypatch):
    monkeypatch.setenv("CORS_ORIGINS", "http://localhost:15173")
    cfg = _reload_config()
    assert cfg.CORS_ORIGINS == ["http://localhost:15173"]


def test_cors_origins_empty_env(monkeypatch):
    monkeypatch.setenv("CORS_ORIGINS", "")
    cfg = _reload_config()
    assert cfg.CORS_ORIGINS == []


def test_non_default_origin_preflight_allowed_when_configured(monkeypatch):
    from fastapi import FastAPI
    from fastapi.middleware.cors import CORSMiddleware
    from fastapi.testclient import TestClient

    monkeypatch.setenv("CORS_ORIGINS", "http://localhost:15173")
    cfg = _reload_config()

    probe = FastAPI()

    @probe.get("/health")
    def health():
        return {"data": {"status": "ok"}}

    probe.add_middleware(
        CORSMiddleware,
        allow_origins=cfg.CORS_ORIGINS,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    with TestClient(probe) as client:
        preflight = client.options(
            "/health",
            headers={
                "Origin": "http://localhost:15173",
                "Access-Control-Request-Method": "GET",
            },
        )
        assert preflight.status_code == 200
        assert preflight.headers.get("access-control-allow-origin") == "http://localhost:15173"

        default_origin = client.options(
            "/health",
            headers={
                "Origin": "http://localhost:9999",
                "Access-Control-Request-Method": "GET",
            },
        )
        assert default_origin.status_code == 400


def test_app_registers_cors_middleware():
    from app.main import app

    names = [m.cls.__name__ for m in app.user_middleware]
    assert "CORSMiddleware" in names