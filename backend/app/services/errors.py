class AppError(Exception):
    status_code = 400
    code = "INVALID_REQUEST"
    default_message = "Request could not be processed."

    def __init__(self, message: str | None = None, details: dict | None = None):
        self.message = message or self.default_message
        self.details = details or {}


class InvalidQueryError(AppError):
    status_code = 400
    code = "INVALID_QUERY"
    default_message = "Query parameters are invalid."


class InvalidRequestError(AppError):
    status_code = 400
    code = "INVALID_REQUEST"
    default_message = "The request could not be parsed."


class InvalidChangesError(AppError):
    status_code = 422
    code = "INVALID_CHANGES"
    default_message = "The changes payload is invalid."


class InvalidReferenceError(AppError):
    status_code = 422
    code = "INVALID_REFERENCE"
    default_message = "A referenced entity does not exist."


class PositionNotInDepartmentError(AppError):
    status_code = 422
    code = "POSITION_NOT_IN_DEPARTMENT"
    default_message = "The selected position does not belong to the selected department."


class ContractEndDateRequiredError(AppError):
    status_code = 422
    code = "CONTRACT_END_DATE_REQUIRED"
    default_message = "A contract end date is required for CONTRACTOR employment."


class VersionConflictError(AppError):
    status_code = 409
    code = "VERSION_CONFLICT"
    default_message = "Record was updated by another operation. Please refresh and retry."


class EmployeeNotFoundError(AppError):
    status_code = 404
    code = "EMPLOYEE_NOT_FOUND"
    default_message = "The requested employee was not found."


class DepartmentNotFoundError(AppError):
    status_code = 404
    code = "DEPARTMENT_NOT_FOUND"
    default_message = "The requested department was not found."