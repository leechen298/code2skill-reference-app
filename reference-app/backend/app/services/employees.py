from datetime import date
from typing import Optional

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.db.models import Department, Employee, Office, Position
from app.services.errors import EmployeeNotFoundError, InvalidQueryError
from app.services.serializers import parse_strict_date, serialize_employee

STATUS_ENUM = frozenset({"ACTIVE", "ON_LEAVE", "INACTIVE"})


def _strip(value: Optional[str]) -> Optional[str]:
    if value is None:
        return None
    stripped = value.strip()
    return stripped if stripped else None


def _parse_date(value: Optional[str], name: str) -> Optional[date]:
    if value is None or value == "":
        return None
    try:
        return parse_strict_date(value)
    except ValueError:
        raise InvalidQueryError(
            f"{name} must be a valid date in YYYY-MM-DD format.", {name: value}
        )


def list_employees(
    db: Session,
    keyword: Optional[str] = None,
    departmentId: Optional[str] = None,
    status: Optional[str] = None,
    hireDateFrom: Optional[str] = None,
    hireDateTo: Optional[str] = None,
    page: int = 1,
    pageSize: int = 20,
) -> dict:
    hire_date_from = _parse_date(hireDateFrom, "hireDateFrom")
    hire_date_to = _parse_date(hireDateTo, "hireDateTo")
    if hire_date_from and hire_date_to and hire_date_from > hire_date_to:
        raise InvalidQueryError(
            "hireDateFrom must not be later than hireDateTo.",
            {"hireDateFrom": hireDateFrom, "hireDateTo": hireDateTo},
        )
    if status is not None and status not in STATUS_ENUM:
        raise InvalidQueryError(
            "status must be one of ACTIVE, ON_LEAVE, INACTIVE.", {"status": status}
        )

    filters = []
    kw = _strip(keyword)
    if kw:
        filters.append(
            or_(
                Employee.name.contains(kw, autoescape=True),
                Employee.employeeNo.contains(kw, autoescape=True),
            )
        )
    dept = _strip(departmentId)
    if dept:
        filters.append(Employee.departmentId == dept)
    if status:
        filters.append(Employee.status == status)
    if hire_date_from:
        filters.append(Employee.hireDate >= hire_date_from)
    if hire_date_to:
        filters.append(Employee.hireDate <= hire_date_to)

    total = db.scalar(select(func.count()).select_from(Employee).where(*filters)) or 0
    rows = db.scalars(
        select(Employee)
        .where(*filters)
        .order_by(Employee.employeeNo.asc(), Employee.employeeId.asc())
        .offset((page - 1) * pageSize)
        .limit(pageSize)
    ).all()
    items = [serialize_employee(e) for e in rows]
    return {"items": items, "page": page, "pageSize": pageSize, "total": total}


def get_employee(db: Session, employeeId: str) -> dict:
    employee = db.get(Employee, employeeId)
    if employee is None:
        raise EmployeeNotFoundError(None, {"employeeId": employeeId})
    return serialize_employee(employee)
