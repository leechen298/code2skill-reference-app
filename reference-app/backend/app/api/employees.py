from typing import Optional

from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy.orm import Session

from app.api.errors import InvalidQueryError
from app.api.requests import parse_json_object
from app.db.session import get_db
from app.services.creates import create_employee
from app.services.employees import get_employee, list_employees

router = APIRouter()


@router.post("/employees", status_code=201)
async def create_employee_record(request: Request, db: Session = Depends(get_db)):
    payload = await parse_json_object(request)
    return {"data": create_employee(db, payload)}


def _validate_page(page, page_size):
    if page is None or (isinstance(page, bool)) or not isinstance(page, int) or page < 1:
        raise InvalidQueryError(
            "page must be a positive integer.", {"field": "page", "value": page}
        )
    if (
        page_size is None
        or isinstance(page_size, bool)
        or not isinstance(page_size, int)
        or page_size < 1
        or page_size > 100
    ):
        raise InvalidQueryError(
            "pageSize must be an integer between 1 and 100.",
            {"field": "pageSize", "value": page_size},
        )
    return page, page_size


@router.get("/employees")
def read_employees(
    keyword: Optional[str] = Query(default=None),
    departmentId: Optional[str] = Query(default=None),
    status: Optional[str] = Query(default=None),
    hireDateFrom: Optional[str] = Query(default=None),
    hireDateTo: Optional[str] = Query(default=None),
    page: Optional[int] = Query(default=1),
    pageSize: Optional[int] = Query(default=20),
    db: Session = Depends(get_db),
):
    page, page_size = _validate_page(page, pageSize)
    return {
        "data": list_employees(
            db,
            keyword=_strip_or_none(keyword),
            departmentId=_strip_or_none(departmentId),
            status=_strip_or_none(status),
            hireDateFrom=hireDateFrom,
            hireDateTo=hireDateTo,
            page=page,
            pageSize=page_size,
        )
    }


@router.get("/employees/{employeeId}")
def read_employee_detail(employeeId: str, db: Session = Depends(get_db)):
    return {"data": get_employee(db, employeeId)}


def _strip_or_none(value: Optional[str]) -> Optional[str]:
    if value is None:
        return None
    stripped = value.strip()
    return stripped if stripped else None
