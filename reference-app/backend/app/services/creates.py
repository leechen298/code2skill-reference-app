from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import ACTOR
from app.db.models import (
    AuditLog,
    Employee,
    new_audit_log_id,
    new_employee_identity,
)
from app.services.assignments import (
    EDITABLE_ASSIGNMENT_FIELDS,
    coerce_assignment_changes,
    validate_assignment_state,
)
from app.services.errors import InvalidChangesError, InvalidRequestError
from app.services.serializers import (
    parse_strict_date,
    safe_detail_value,
    serialize_date,
    serialize_employee,
    utc_iso_8601,
)

REQUIRED_CREATE_FIELDS = frozenset(
    {
        "name",
        "hireDate",
        "departmentId",
        "positionId",
        "officeId",
        "employmentType",
    }
)
ALLOWED_CREATE_FIELDS = REQUIRED_CREATE_FIELDS | {"contractEndDate"}


def _coerce_create_payload(payload: dict) -> dict:
    missing = REQUIRED_CREATE_FIELDS - set(payload)
    if missing:
        raise InvalidRequestError(
            "Request body is missing required employee fields.",
            {"fields": sorted(missing)},
        )

    unknown = set(payload) - ALLOWED_CREATE_FIELDS
    if unknown:
        raise InvalidChangesError(
            "Request body contains fields that cannot be supplied when creating an employee.",
            {"fields": sorted(unknown)},
        )

    name = payload["name"]
    if not isinstance(name, str) or not name.strip():
        raise InvalidChangesError(
            "name must be a non-empty string.",
            {"field": "name", "value": safe_detail_value(name)},
        )
    name = name.strip()
    if len(name) > 64:
        raise InvalidChangesError(
            "name must contain no more than 64 characters.",
            {"field": "name"},
        )

    hire_date_raw = payload["hireDate"]
    try:
        hire_date = parse_strict_date(hire_date_raw)
    except (TypeError, ValueError):
        raise InvalidChangesError(
            "hireDate must be a valid date in YYYY-MM-DD format.",
            {"field": "hireDate", "value": safe_detail_value(hire_date_raw)},
        )

    assignment_payload = {
        field: payload.get(field)
        for field in EDITABLE_ASSIGNMENT_FIELDS
    }
    assignment = coerce_assignment_changes(assignment_payload)
    return {"name": name, "hireDate": hire_date, **assignment}


def _creation_changes(values: dict) -> dict:
    return {
        "name": values["name"],
        "hireDate": serialize_date(values["hireDate"]),
        "departmentId": values["departmentId"],
        "positionId": values["positionId"],
        "officeId": values["officeId"],
        "employmentType": values["employmentType"],
        "contractEndDate": serialize_date(values["contractEndDate"]),
    }


def _creation_after(employee: Employee) -> dict:
    return {
        "employeeId": employee.employeeId,
        "employeeNo": employee.employeeNo,
        "name": employee.name,
        "departmentId": employee.departmentId,
        "positionId": employee.positionId,
        "officeId": employee.officeId,
        "status": employee.status,
        "employmentType": employee.employmentType,
        "contractEndDate": serialize_date(employee.contractEndDate),
        "hireDate": serialize_date(employee.hireDate),
        "version": employee.version,
        "updatedAt": utc_iso_8601(employee.updatedAt),
    }


def create_employee(db: Session, payload: dict) -> dict:
    values = _coerce_create_payload(payload)
    assignment = {field: values[field] for field in EDITABLE_ASSIGNMENT_FIELDS}
    validate_assignment_state(
        db,
        assignment,
        employee_id=None,
        changed_fields=EDITABLE_ASSIGNMENT_FIELDS,
    )

    # UUID-backed identifiers are checked again by database uniqueness constraints.
    # Retrying the complete transaction makes a collision fail closed without leaving
    # an employee or an orphaned creation audit.
    for attempt in range(3):
        employee_id, employee_no = new_employee_identity()
        audit_log_id = new_audit_log_id()
        now = datetime.now(timezone.utc)
        employee = Employee(
            employeeId=employee_id,
            employeeNo=employee_no,
            name=values["name"],
            departmentId=values["departmentId"],
            positionId=values["positionId"],
            officeId=values["officeId"],
            status="ACTIVE",
            employmentType=values["employmentType"],
            contractEndDate=values["contractEndDate"],
            hireDate=values["hireDate"],
            version=1,
            updatedAt=now,
        )
        try:
            db.add(employee)
            # AuditLog has only the employee foreign key and no ORM relationship;
            # flush explicitly so SQLite can validate the audit insert afterwards.
            db.flush()
            audit = AuditLog(
                auditLogId=audit_log_id,
                employeeId=employee_id,
                actor=ACTOR,
                expectedVersion=0,
                versionBefore=0,
                versionAfter=1,
                before={},
                changes=_creation_changes(values),
                after=_creation_after(employee),
                createdAt=now,
            )
            db.add(audit)
            db.commit()
        except IntegrityError:
            db.rollback()
            identity_collision = (
                db.get(Employee, employee_id) is not None
                or db.scalar(
                    select(Employee.employeeId).where(Employee.employeeNo == employee_no)
                )
                is not None
                or db.get(AuditLog, audit_log_id) is not None
            )
            if not identity_collision or attempt == 2:
                raise
            continue
        except Exception:
            db.rollback()
            raise

        db.expire_all()
        created = db.get(Employee, employee_id)
        return serialize_employee(created)

    raise RuntimeError("employee identity generation exhausted")
