from fastapi import APIRouter

from app.api import employees, health, reference, updates

router = APIRouter()
router.include_router(health.router)
router.include_router(employees.router)
router.include_router(reference.router)
router.include_router(updates.router)

__all__ = ["router"]