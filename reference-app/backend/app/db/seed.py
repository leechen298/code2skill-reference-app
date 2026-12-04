from datetime import date

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session, sessionmaker

from app.config import SEED_VERSION
from app.db.base import Base
from app.db.models import FIXED_UPDATED_AT, AuditLog, Department, Employee, Office, Position
from app.db.session import engine

SEED_DEPARTMENTS = [
    {"departmentId": "dept-eng", "name": "工程部", "active": True},
    {"departmentId": "dept-ops", "name": "运营部", "active": True},
    {"departmentId": "dept-fin", "name": "财务部", "active": True},
]

SEED_POSITIONS = [
    {"positionId": "pos-eng-backend", "departmentId": "dept-eng", "name": "后端工程师", "active": True},
    {"positionId": "pos-eng-frontend", "departmentId": "dept-eng", "name": "前端工程师", "active": True},
    {"positionId": "pos-ops-dispatcher", "departmentId": "dept-ops", "name": "调度专员", "active": True},
    {"positionId": "pos-ops-quality", "departmentId": "dept-ops", "name": "质量专员", "active": True},
    {"positionId": "pos-fin-accountant", "departmentId": "dept-fin", "name": "会计", "active": True},
    {"positionId": "pos-fin-analyst", "departmentId": "dept-fin", "name": "财务分析师", "active": True},
]

SEED_OFFICES = [
    {"officeId": "office-guangzhou", "name": "广州办公室", "city": "广州", "active": True},
    {"officeId": "office-shenzhen", "name": "深圳办公室", "city": "深圳", "active": True},
    {"officeId": "office-remote", "name": "远程办公", "city": "Remote", "active": True},
]

SEED_EMPLOYEES = [
    {"employeeId": "emp-001", "employeeNo": "E1001", "name": "林嘉怡", "departmentId": "dept-eng", "positionId": "pos-eng-backend", "officeId": "office-shenzhen", "status": "ACTIVE", "employmentType": "FULL_TIME", "contractEndDate": None, "hireDate": "2023-03-06"},
    {"employeeId": "emp-002", "employeeNo": "E1002", "name": "王拓", "departmentId": "dept-eng", "positionId": "pos-eng-frontend", "officeId": "office-guangzhou", "status": "ACTIVE", "employmentType": "FULL_TIME", "contractEndDate": None, "hireDate": "2023-08-21"},
    {"employeeId": "emp-003", "employeeNo": "E1003", "name": "苏蔚", "departmentId": "dept-ops", "positionId": "pos-ops-dispatcher", "officeId": "office-guangzhou", "status": "ACTIVE", "employmentType": "PART_TIME", "contractEndDate": None, "hireDate": "2024-01-08"},
    {"employeeId": "emp-004", "employeeNo": "E1004", "name": "罗安", "departmentId": "dept-ops", "positionId": "pos-ops-quality", "officeId": "office-remote", "status": "ON_LEAVE", "employmentType": "FULL_TIME", "contractEndDate": None, "hireDate": "2022-11-14"},
    {"employeeId": "emp-005", "employeeNo": "E1005", "name": "陈晨", "departmentId": "dept-eng", "positionId": "pos-eng-frontend", "officeId": "office-shenzhen", "status": "ACTIVE", "employmentType": "FULL_TIME", "contractEndDate": None, "hireDate": "2024-04-15"},
    {"employeeId": "emp-006", "employeeNo": "E1006", "name": "吴桐", "departmentId": "dept-fin", "positionId": "pos-fin-accountant", "officeId": "office-guangzhou", "status": "ACTIVE", "employmentType": "FULL_TIME", "contractEndDate": None, "hireDate": "2021-09-27"},
    {"employeeId": "emp-007", "employeeNo": "E1007", "name": "梁晴", "departmentId": "dept-fin", "positionId": "pos-fin-analyst", "officeId": "office-remote", "status": "ACTIVE", "employmentType": "CONTRACTOR", "contractEndDate": "2027-03-31", "hireDate": "2025-02-10"},
    {"employeeId": "emp-008", "employeeNo": "E1008", "name": "周启", "departmentId": "dept-ops", "positionId": "pos-ops-dispatcher", "officeId": "office-shenzhen", "status": "INACTIVE", "employmentType": "PART_TIME", "contractEndDate": None, "hireDate": "2020-06-18"},
    {"employeeId": "emp-009", "employeeNo": "E1009", "name": "陈晨", "departmentId": "dept-ops", "positionId": "pos-ops-quality", "officeId": "office-guangzhou", "status": "ACTIVE", "employmentType": "CONTRACTOR", "contractEndDate": "2027-12-31", "hireDate": "2025-05-12"},
    {"employeeId": "emp-010", "employeeNo": "E1010", "name": "姚宁", "departmentId": "dept-eng", "positionId": "pos-eng-backend", "officeId": "office-remote", "status": "ACTIVE", "employmentType": "PART_TIME", "contractEndDate": None, "hireDate": "2024-10-09"},
    {"employeeId": "emp-011", "employeeNo": "E1011", "name": "郑禾", "departmentId": "dept-fin", "positionId": "pos-fin-accountant", "officeId": "office-shenzhen", "status": "ON_LEAVE", "employmentType": "FULL_TIME", "contractEndDate": None, "hireDate": "2022-02-28"},
    {"employeeId": "emp-012", "employeeNo": "E1012", "name": "唐璐", "departmentId": "dept-fin", "positionId": "pos-fin-analyst", "officeId": "office-guangzhou", "status": "ACTIVE", "employmentType": "FULL_TIME", "contractEndDate": None, "hireDate": "2023-12-04"},
]

def _parse_date(value: str | None) -> date | None:
    if value is None:
        return None
    return date.fromisoformat(value)


def create_tables() -> None:
    from app.db import models  # noqa: F401

    Base.metadata.create_all(bind=engine)


def drop_tables() -> None:
    from app.db import models  # noqa: F401

    Base.metadata.drop_all(bind=engine)


def empty_db(db: Session) -> None:
    db.execute(delete(AuditLog))
    db.execute(delete(Employee))
    db.execute(delete(Position))
    db.execute(delete(Office))
    db.execute(delete(Department))


def seed_data(db: Session) -> None:
    for row in SEED_DEPARTMENTS:
        db.add(Department(**row))
    db.flush()
    for row in SEED_POSITIONS:
        db.add(Position(**row))
    for row in SEED_OFFICES:
        db.add(Office(**row))
    db.flush()
    for row in SEED_EMPLOYEES:
        db.add(
            Employee(
                employeeId=row["employeeId"],
                employeeNo=row["employeeNo"],
                name=row["name"],
                departmentId=row["departmentId"],
                positionId=row["positionId"],
                officeId=row["officeId"],
                status=row["status"],
                employmentType=row["employmentType"],
                contractEndDate=_parse_date(row["contractEndDate"]),
                hireDate=_parse_date(row["hireDate"]),
                version=SEED_VERSION,
                updatedAt=FIXED_UPDATED_AT,
            )
        )
    db.flush()


def counts(db: Session) -> dict:
    return {
        "departments": db.scalar(select(func.count()).select_from(Department)) or 0,
        "positions": db.scalar(select(func.count()).select_from(Position)) or 0,
        "offices": db.scalar(select(func.count()).select_from(Office)) or 0,
        "employees": db.scalar(select(func.count()).select_from(Employee)) or 0,
        "auditLogs": db.scalar(select(func.count()).select_from(AuditLog)) or 0,
    }


def reset_demo_data(db: Session) -> dict:
    try:
        empty_db(db)
        seed_data(db)
        result = counts(db)
        db.commit()
    except Exception:
        db.rollback()
        raise
    return result


def seed_if_empty(target_engine=None) -> bool:
    eng = target_engine or engine
    factory = sessionmaker(bind=eng, autoflush=False, expire_on_commit=False)
    db = factory()
    try:
        existing = counts(db)
        if any(existing.values()):
            return False
        try:
            seed_data(db)
            db.commit()
        except Exception:
            db.rollback()
            raise
        return True
    finally:
        db.close()
