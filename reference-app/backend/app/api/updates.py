from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from app.api.errors import InvalidChangesError, InvalidRequestError
from app.api.requests import parse_json_object
from app.db.session import get_db
from app.services.updates import update_employee

router = APIRouter()


@router.patch("/employees/{employeeId}")
async def patch_employee(employeeId: str, request: Request, db: Session = Depends(get_db)):
    payload = await parse_json_object(request)
    if "expectedVersion" not in payload or "changes" not in payload:
        raise InvalidRequestError(
            "Request body must contain top-level `expectedVersion` and `changes`.",
            {"fields": ["expectedVersion", "changes"]},
        )
    expected_version = payload["expectedVersion"]
    changes = payload["changes"]
    if (
        isinstance(expected_version, bool)
        or not isinstance(expected_version, int)
        or expected_version <= 0
    ):
        raise InvalidRequestError(
            "`expectedVersion` must be a positive integer.",
            {"field": "expectedVersion", "value": expected_version},
        )
    if not isinstance(changes, dict):
        raise InvalidChangesError("`changes` must be an object.", {"field": "changes"})
    result = update_employee(
        db, employeeId, expectedVersion=expected_version, changes=changes
    )
    return {"data": result}
