import re
from datetime import date, datetime, timezone

from app.db.models import Employee

_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def parse_strict_date(value: str) -> date:
    if not isinstance(value, str) or not _DATE_RE.match(value):
        raise ValueError("date must be a strict YYYY-MM-DD string.")
    return date.fromisoformat(value)


def safe_detail_value(value):
    if value is None or isinstance(value, (str, int, float, bool)):
        return value
    return type(value).__name__


def utc_iso_8601(dt: datetime) -> str:
    if dt is None:
        return None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


def serialize_date(value: date | None) -> str | None:
    return value.isoformat() if value else None


def serialize_employee(employee: Employee) -> dict:
    department = employee.department
    position = employee.position
    office = employee.office
    return {
        "employeeId": employee.employeeId,
        "employeeNo": employee.employeeNo,
        "name": employee.name,
        "departmentId": employee.departmentId,
        "departmentName": department.name if department else None,
        "positionId": employee.positionId,
        "positionName": position.name if position else None,
        "officeId": employee.officeId,
        "officeName": office.name if office else None,
        "status": employee.status,
        "employmentType": employee.employmentType,
        "contractEndDate": serialize_date(employee.contractEndDate),
        "hireDate": serialize_date(employee.hireDate),
        "version": employee.version,
        "updatedAt": utc_iso_8601(employee.updatedAt),
    }
