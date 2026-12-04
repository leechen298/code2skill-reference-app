from sqlalchemy.orm import Session

from app.db.models import EMPLOYMENT_TYPES, Department, Office, Position
from app.services.errors import (
    ContractEndDateRequiredError,
    InvalidChangesError,
    InvalidReferenceError,
    PositionNotInDepartmentError,
)
from app.services.serializers import parse_strict_date, safe_detail_value

EDITABLE_ASSIGNMENT_FIELDS = frozenset(
    {"departmentId", "positionId", "officeId", "employmentType", "contractEndDate"}
)


def _context(employee_id: str | None) -> dict:
    return {"employeeId": employee_id} if employee_id is not None else {}


def coerce_assignment_changes(changes: dict, employee_id: str | None = None) -> dict:
    context = _context(employee_id)
    if not isinstance(changes, dict):
        raise InvalidChangesError("changes must be an object.", context)

    unknown = set(changes) - EDITABLE_ASSIGNMENT_FIELDS
    if unknown:
        raise InvalidChangesError(
            "changes contains fields that are not editable.",
            {**context, "fields": sorted(unknown)},
        )
    if not changes:
        raise InvalidChangesError("changes must not be empty.", context)

    coerced: dict = {}
    for key, value in changes.items():
        if key in ("departmentId", "positionId", "officeId"):
            if not isinstance(value, str) or not value.strip():
                raise InvalidChangesError(
                    f"{key} must be a non-empty string.",
                    {**context, "field": key, "value": safe_detail_value(value)},
                )
            coerced[key] = value
        elif key == "employmentType":
            if not isinstance(value, str):
                raise InvalidChangesError(
                    "employmentType must be a string.",
                    {
                        **context,
                        "field": "employmentType",
                        "value": safe_detail_value(value),
                    },
                )
            if value not in EMPLOYMENT_TYPES:
                raise InvalidChangesError(
                    "employmentType must be one of FULL_TIME, PART_TIME, CONTRACTOR.",
                    {**context, "employmentType": value},
                )
            coerced[key] = value
        elif key == "contractEndDate":
            if value is None:
                coerced[key] = None
            elif isinstance(value, str):
                try:
                    coerced[key] = parse_strict_date(value)
                except ValueError:
                    raise InvalidChangesError(
                        "contractEndDate must be a valid date in YYYY-MM-DD format.",
                        {**context, "contractEndDate": safe_detail_value(value)},
                    )
            else:
                raise InvalidChangesError(
                    "contractEndDate must be a date string or null.",
                    {**context, "contractEndDate": safe_detail_value(value)},
                )
    return coerced


def validate_assignment_state(
    db: Session,
    assignment: dict,
    *,
    employee_id: str | None = None,
    changed_fields: frozenset[str] = EDITABLE_ASSIGNMENT_FIELDS,
) -> None:
    department_id = assignment["departmentId"]
    position_id = assignment["positionId"]
    office_id = assignment["officeId"]
    employment_type = assignment["employmentType"]
    contract_end_date = assignment["contractEndDate"]
    context = _context(employee_id)

    department = db.get(Department, department_id)
    if department is None:
        raise InvalidReferenceError(
            "departmentId does not reference an existing department.",
            {**context, "departmentId": department_id},
        )
    if "departmentId" in changed_fields and not department.active:
        raise InvalidReferenceError(
            "departmentId references an inactive department.",
            {**context, "departmentId": department_id},
        )

    office = db.get(Office, office_id)
    if office is None:
        raise InvalidReferenceError(
            "officeId does not reference an existing office.",
            {**context, "officeId": office_id},
        )
    if "officeId" in changed_fields and not office.active:
        raise InvalidReferenceError(
            "officeId references an inactive office.",
            {**context, "officeId": office_id},
        )

    position = db.get(Position, position_id)
    if position is None:
        raise InvalidReferenceError(
            "positionId does not reference an existing position.",
            {**context, "positionId": position_id},
        )
    if "positionId" in changed_fields and not position.active:
        raise InvalidReferenceError(
            "positionId references an inactive position.",
            {**context, "positionId": position_id},
        )
    if position.departmentId != department_id:
        raise PositionNotInDepartmentError(
            None,
            {**context, "departmentId": department_id, "positionId": position_id},
        )

    if employment_type == "CONTRACTOR" and contract_end_date is None:
        raise ContractEndDateRequiredError(
            None,
            {**context, "employmentType": employment_type},
        )
    if employment_type != "CONTRACTOR" and contract_end_date is not None:
        raise InvalidChangesError(
            "contractEndDate must be null for non-contractor employment types.",
            {**context, "employmentType": employment_type},
        )
