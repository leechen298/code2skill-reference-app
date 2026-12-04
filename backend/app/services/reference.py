from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models import Department, Office, Position
from app.services.errors import DepartmentNotFoundError


def list_departments(db: Session) -> list[dict]:
    rows = db.scalars(
        select(Department).order_by(Department.name.asc(), Department.departmentId.asc())
    ).all()
    return [
        {"departmentId": d.departmentId, "name": d.name, "active": d.active} for d in rows
    ]


def list_positions_for_department(db: Session, departmentId: str) -> list[dict]:
    department = db.get(Department, departmentId)
    if department is None:
        raise DepartmentNotFoundError(None, {"departmentId": departmentId})
    rows = db.scalars(
        select(Position)
        .where(Position.departmentId == departmentId)
        .order_by(Position.name.asc(), Position.positionId.asc())
    ).all()
    return [
        {
            "positionId": p.positionId,
            "departmentId": p.departmentId,
            "name": p.name,
            "active": p.active,
        }
        for p in rows
    ]


def list_offices(db: Session) -> list[dict]:
    rows = db.scalars(select(Office).order_by(Office.name.asc(), Office.officeId.asc())).all()
    return [
        {"officeId": o.officeId, "name": o.name, "city": o.city, "active": o.active} for o in rows
    ]