from datetime import date, datetime, timezone

from sqlalchemy import update
from sqlalchemy.orm import Session

from app.config import ACTOR
from app.db.models import AuditLog, Employee, new_audit_log_id
from app.services.assignments import (
    coerce_assignment_changes,
    validate_assignment_state,
)
from app.services.errors import (
    EmployeeNotFoundError,
    InvalidChangesError,
    VersionConflictError,
)
from app.services.serializers import serialize_date, serialize_employee


def _snapshot(employee: Employee) -> dict:
    return {
        "departmentId": employee.departmentId,
        "positionId": employee.positionId,
        "officeId": employee.officeId,
        "employmentType": employee.employmentType,
        "contractEndDate": serialize_date(employee.contractEndDate),
    }


def update_employee(
    db: Session,
    employee_id: str,
    *,
    expectedVersion: int,
    changes: dict,
) -> dict:
    employee = db.get(Employee, employee_id)
    if employee is None:
        raise EmployeeNotFoundError(None, {"employeeId": employee_id})

    if expectedVersion != employee.version:
        raise VersionConflictError(
            None,
            {
                "employeeId": employee_id,
                "expectedVersion": expectedVersion,
                "currentVersion": employee.version,
            },
        )

    coerced = coerce_assignment_changes(changes, employee_id)

    before = _snapshot(employee)

    changed: dict = {}
    for key, value in coerced.items():
        current = before[key]
        normalized = value.isoformat() if isinstance(value, date) else value
        if normalized != current:
            changed[key] = value
    if not changed:
        raise InvalidChangesError(
            "changes contains no actual modification; all submitted values already match the current record.",
            {"employeeId": employee_id},
        )

    merged = dict(before)
    for key, value in changed.items():
        merged[key] = value

    validate_assignment_state(
        db,
        merged,
        employee_id=employee_id,
        changed_fields=frozenset(changed),
    )

    version_before = employee.version
    version_after = version_before + 1
    now = datetime.now(timezone.utc)

    attribute_updates = {key: merged[key] for key in changed}
    attribute_updates["version"] = version_after
    attribute_updates["updatedAt"] = now

    result = db.execute(
        update(Employee)
        .where(Employee.employeeId == employee_id, Employee.version == version_before)
        .values(**attribute_updates)
    )
    if result.rowcount != 1:
        db.rollback()
        current = db.get(Employee, employee_id)
        raise VersionConflictError(
            None,
            {
                "employeeId": employee_id,
                "expectedVersion": expectedVersion,
                "currentVersion": current.version if current else version_before,
            },
        )

    audit = AuditLog(
        auditLogId=new_audit_log_id(),
        employeeId=employee_id,
        actor=ACTOR,
        expectedVersion=expectedVersion,
        versionBefore=version_before,
        versionAfter=version_after,
        before=before,
        changes={
            k: (v.isoformat() if isinstance(v, date) else v)
            for k, v in changed.items()
        },
        after={
            k: (v.isoformat() if isinstance(v, date) else v)
            for k, v in merged.items()
        },
        createdAt=now,
    )
    db.add(audit)
    try:
        db.commit()
    except Exception:
        db.rollback()
        raise

    db.expire_all()
    updated = db.get(Employee, employee_id)
    return serialize_employee(updated)
