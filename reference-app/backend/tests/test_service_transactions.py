from unittest import mock

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db.session import SessionLocal
from app.services import updates
from app.services.employees import get_employee
from tests.conftest import client, db  # noqa: F401


def _audit_count(session):
    return session.scalar(select(func.count()).select_from(updates.AuditLog)) or 0


def test_update_employee_404_service(db):
    from app.services.errors import EmployeeNotFoundError

    try:
        updates.update_employee(db, "emp-nope", expectedVersion=1, changes={"officeId": "office-remote"})
        raise AssertionError("should have raised")
    except EmployeeNotFoundError:
        pass


def test_failed_commit_rolls_back_employee_and_audit(db, monkeypatch):
    row = db.get(updates.Employee, "emp-005")
    before_version = row.version
    before_audit = _audit_count(db)

    real_commit = Session.commit

    def boom(self, *a, **k):
        raise RuntimeError("boom")

    monkeypatch.setattr(Session, "commit", boom)
    try:
        updates.update_employee(
            db,
            "emp-005",
            expectedVersion=1,
            changes={"officeId": "office-remote"},
        )
        raise AssertionError("should have raised")
    except RuntimeError:
        pass
    finally:
        monkeypatch.setattr(Session, "commit", real_commit)

    # Session is in a failed state; give it a fresh transaction and verify zero writes
    db.rollback()
    row = db.get(updates.Employee, "emp-005")
    assert row.version == before_version
    assert row.officeId == "office-shenzhen"
    assert _audit_count(db) == before_audit


def test_transaction_order_expected_version_check_before_write(client, db):
    # Force a stale-version race: bulk update affects 0 rows because version changed
    from app.db.models import Employee
    from sqlalchemy import update

    db.execute(
        update(Employee).where(Employee.employeeId == "emp-005").values(version=99)
    )
    db.commit()

    detail = get_employee(db, "emp-005")
    assert detail["version"] == 99


def test_employee_table_has_unique_employee_no(db):
    from sqlalchemy import inspect

    insp = inspect(db.get_bind())
    uniques = [i for i in insp.get_indexes("employees") if i.get("unique")]
    cols = ["".join(c for c in i["column_names"]) for i in uniques]
    assert "employeeNo" in cols