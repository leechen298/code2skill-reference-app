import uuid
from datetime import date, datetime, timezone

from sqlalchemy import JSON, Boolean, Date, DateTime, ForeignKey, Integer, String, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base

FIXED_UPDATED_AT = datetime(2026, 9, 13, 0, 0, 0, tzinfo=timezone.utc)

EMPLOYEE_STATUSES = frozenset({"ACTIVE", "ON_LEAVE", "INACTIVE"})
EMPLOYMENT_TYPES = frozenset({"FULL_TIME", "PART_TIME", "CONTRACTOR"})


class Department(Base):
    __tablename__ = "departments"

    departmentId: Mapped[str] = mapped_column(String(32), primary_key=True)
    name: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)


class Position(Base):
    __tablename__ = "positions"

    positionId: Mapped[str] = mapped_column(String(32), primary_key=True)
    departmentId: Mapped[str] = mapped_column(
        ForeignKey("departments.departmentId"), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(String(64), nullable=False)
    active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)


class Office(Base):
    __tablename__ = "offices"

    officeId: Mapped[str] = mapped_column(String(32), primary_key=True)
    name: Mapped[str] = mapped_column(String(64), nullable=False)
    city: Mapped[str] = mapped_column(String(64), nullable=False)
    active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)


class Employee(Base):
    __tablename__ = "employees"

    employeeId: Mapped[str] = mapped_column(String(32), primary_key=True)
    employeeNo: Mapped[str] = mapped_column(String(32), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(64), nullable=False)
    departmentId: Mapped[str] = mapped_column(
        ForeignKey("departments.departmentId"), nullable=False, index=True
    )
    positionId: Mapped[str] = mapped_column(
        ForeignKey("positions.positionId"), nullable=False
    )
    officeId: Mapped[str] = mapped_column(ForeignKey("offices.officeId"), nullable=False)
    status: Mapped[str] = mapped_column(String(16), nullable=False)
    employmentType: Mapped[str] = mapped_column(String(16), nullable=False)
    contractEndDate: Mapped[date | None] = mapped_column(Date, nullable=True)
    hireDate: Mapped[date] = mapped_column(Date, nullable=False)
    version: Mapped[int] = mapped_column(Integer, nullable=False)
    updatedAt: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False
    )

    department: Mapped["Department"] = relationship(foreign_keys=[departmentId])
    position: Mapped["Position"] = relationship(foreign_keys=[positionId])
    office: Mapped["Office"] = relationship(foreign_keys=[officeId])


class AuditLog(Base):
    __tablename__ = "audit_logs"

    auditLogId: Mapped[str] = mapped_column(String(40), primary_key=True)
    employeeId: Mapped[str] = mapped_column(
        ForeignKey("employees.employeeId"), nullable=False, index=True
    )
    actor: Mapped[str] = mapped_column(String(64), nullable=False)
    expectedVersion: Mapped[int] = mapped_column(Integer, nullable=False)
    versionBefore: Mapped[int] = mapped_column(Integer, nullable=False)
    versionAfter: Mapped[int] = mapped_column(Integer, nullable=False)
    before: Mapped[dict] = mapped_column(JSON, nullable=False)
    changes: Mapped[dict] = mapped_column(JSON, nullable=False)
    after: Mapped[dict] = mapped_column(JSON, nullable=False)
    createdAt: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False
    )


def new_audit_log_id() -> str:
    return "aud-" + uuid.uuid4().hex[:12]


def new_employee_identity() -> tuple[str, str]:
    token = uuid.uuid4().hex
    return "emp-" + token[:20], "E" + token[:12].upper()
