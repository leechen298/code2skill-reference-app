from datetime import datetime, timezone

import pytest
from sqlalchemy import create_engine, func, select
from sqlalchemy.orm import sessionmaker

from app.db.base import Base
from app.db.models import AuditLog, Department, Employee, Office, Position
from app.db.seed import counts, reset_demo_data, seed_if_empty
from app.services.creates import create_employee
from app.services.updates import update_employee


BUSINESS_TABLES = (
    (Department, Department.departmentId),
    (Position, Position.positionId),
    (Office, Office.officeId),
    (Employee, Employee.employeeId),
    (AuditLog, AuditLog.auditLogId),
)

REPLAY_CREATE_PAYLOAD = {
    "name": "林晓",
    "hireDate": "2026-11-03",
    "departmentId": "dept-eng",
    "positionId": "pos-eng-backend",
    "officeId": "office-shenzhen",
    "employmentType": "FULL_TIME",
}


def test_seed_counts(client):
    resp = client.get("/employees?pageSize=100")
    assert resp.status_code == 200
    body = resp.json()["data"]
    assert body["total"] == 12
    assert len(body["items"]) == 12


def test_seed_departments_positions_offices(client):
    deps = client.get("/departments").json()["data"]["items"]
    assert len(deps) == 3
    assert {d["name"] for d in deps} == {"工程部", "运营部", "财务部"}

    eng_pos = client.get("/departments/dept-eng/positions").json()["data"]["items"]
    assert len(eng_pos) == 2

    offices = client.get("/offices").json()["data"]["items"]
    assert len(offices) == 3


def test_every_seed_employee_has_version_1_and_fixed_updated_at(client):
    details = client.get("/employees/emp-001").json()["data"]
    assert details["version"] == 1
    assert details["updatedAt"] == "2026-09-13T00:00:00Z"


def test_reset_is_idempotent(db):
    first = reset_demo_data(db)
    second = reset_demo_data(db)
    assert first == second == {
        "departments": 3,
        "positions": 6,
        "offices": 3,
        "employees": 12,
        "auditLogs": 0,
    }

    employees = db.scalars(select(Employee).order_by(Employee.employeeId)).all()
    assert len(employees) == 12
    assert all(e.version == 1 for e in employees)
    fixed = datetime(2026, 9, 13, tzinfo=timezone.utc)
    assert all(e.updatedAt.replace(tzinfo=timezone.utc) == fixed for e in employees)


def test_reset_restores_seed_after_same_write_scenario_is_replayed_twice(db):
    original = _business_state(db)
    assert len(original["employees"]) == 12
    assert original["audit_logs"] == []

    for _round in range(2):
        created = create_employee(db, REPLAY_CREATE_PAYLOAD)
        updated = update_employee(
            db,
            "emp-005",
            expectedVersion=1,
            changes={
                "departmentId": "dept-ops",
                "positionId": "pos-ops-dispatcher",
                "officeId": "office-guangzhou",
            },
        )

        changed = _business_state(db)
        assert len(changed["employees"]) == 13
        assert len(changed["audit_logs"]) == 2
        assert created["employeeId"] in {
            employee["employeeId"] for employee in changed["employees"]
        }
        assert updated["version"] == 2
        assert updated["departmentId"] == "dept-ops"

        result = reset_demo_data(db)

        assert result == {
            "departments": 3,
            "positions": 6,
            "offices": 3,
            "employees": 12,
            "auditLogs": 0,
        }
        assert _business_state(db) == original
        assert db.get(Employee, created["employeeId"]) is None


def test_reset_failure_preserves_the_previous_trial(db, monkeypatch):
    create_employee(db, REPLAY_CREATE_PAYLOAD)
    before_reset = _business_state(db)

    def fail_during_seed(session):
        session.add(Department(departmentId="dept-partial", name="临时部门", active=True))
        session.flush()
        raise RuntimeError("interrupted reset")

    monkeypatch.setattr("app.db.seed.seed_data", fail_during_seed)
    with pytest.raises(RuntimeError, match="interrupted reset"):
        reset_demo_data(db)
    assert _business_state(db) == before_reset


def test_duplicate_name_chen_chen_distinct(client):
    items = client.get("/employees?keyword=陈晨&pageSize=100").json()["data"]["items"]
    assert [i["employeeId"] for i in items] == ["emp-005", "emp-009"]
    emp5 = next(i for i in items if i["employeeId"] == "emp-005")
    emp9 = next(i for i in items if i["employeeId"] == "emp-009")
    assert emp5["employeeNo"] != emp9["employeeNo"]
    assert emp5["departmentId"] != emp9["departmentId"]
    assert emp5["positionId"] != emp9["positionId"]
    assert emp5["officeId"] != emp9["officeId"]


def test_statuses_and_employment_types_covered(client):
    items = client.get("/employees?pageSize=100").json()["data"]["items"]
    assert {i["status"] for i in items} == {"ACTIVE", "ON_LEAVE", "INACTIVE"}
    assert {i["employmentType"] for i in items} == {
        "FULL_TIME",
        "PART_TIME",
        "CONTRACTOR",
    }

    contractors = [i for i in items if i["employmentType"] == "CONTRACTOR"]
    assert len(contractors) == 2
    assert all(i["contractEndDate"] is not None for i in contractors)
    non_contractors = [i for i in items if i["employmentType"] != "CONTRACTOR"]
    assert all(i["contractEndDate"] is None for i in non_contractors)


def test_seed_if_empty_seeds_fresh_database(tmp_path):
    engine = create_engine(
        f"sqlite:///{tmp_path / 'fresh.db'}", connect_args={"check_same_thread": False}
    )
    try:
        Base.metadata.create_all(bind=engine)
        assert seed_if_empty(engine) is True
        check = create_engine(
            f"sqlite:///{tmp_path / 'fresh.db'}",
            connect_args={"check_same_thread": False},
        )
        try:
            db_counts = _counts_on(check)
            assert db_counts == {
                "departments": 3,
                "positions": 6,
                "offices": 3,
                "employees": 12,
                "auditLogs": 0,
            }
        finally:
            check.dispose()
    finally:
        engine.dispose()


def test_seed_if_empty_is_idempotent(tmp_path):
    url = f"sqlite:///{tmp_path / 'fresh2.db'}"
    engine = create_engine(url, connect_args={"check_same_thread": False})
    try:
        Base.metadata.create_all(bind=engine)
        assert seed_if_empty(engine) is True
        assert seed_if_empty(engine) is False
        assert seed_if_empty(engine) is False
        check = create_engine(url, connect_args={"check_same_thread": False})
        try:
            assert _counts_on(check)["employees"] == 12
        finally:
            check.dispose()
    finally:
        engine.dispose()


def test_seed_if_empty_skips_non_empty_database(db):
    before = counts(db)
    assert seed_if_empty() is False
    assert counts(db) == before


def test_seed_if_empty_preserves_partially_populated_old_database(tmp_path):
    target = create_engine(
        f"sqlite:///{tmp_path / 'partial.db'}",
        connect_args={"check_same_thread": False},
    )
    factory = sessionmaker(bind=target, autoflush=False, expire_on_commit=False)
    try:
        Base.metadata.create_all(bind=target)
        session = factory()
        try:
            session.add(Department(departmentId="dept-old", name="旧部门", active=True))
            session.commit()
        finally:
            session.close()

        assert seed_if_empty(target) is False
        assert _counts_on(target) == {
            "departments": 1,
            "positions": 0,
            "offices": 0,
            "employees": 0,
            "auditLogs": 0,
        }
    finally:
        target.dispose()


def test_seed_if_empty_rolls_back_failed_seed_without_half_data(tmp_path, monkeypatch):
    import app.db.seed as seed_module

    target = create_engine(
        f"sqlite:///{tmp_path / 'failed.db'}",
        connect_args={"check_same_thread": False},
    )
    try:
        Base.metadata.create_all(bind=target)

        def fail_after_one_row(session):
            session.add(Department(departmentId="dept-half", name="半成品", active=True))
            session.flush()
            raise RuntimeError("simulated seed failure")

        monkeypatch.setattr(seed_module, "seed_data", fail_after_one_row)
        with pytest.raises(RuntimeError, match="simulated seed failure"):
            seed_if_empty(target)

        assert _counts_on(target) == {
            "departments": 0,
            "positions": 0,
            "offices": 0,
            "employees": 0,
            "auditLogs": 0,
        }
    finally:
        target.dispose()


def _counts_on(engine):
    factory = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    session = factory()
    try:
        return {
            "departments": session.scalar(select(func.count()).select_from(Department)) or 0,
            "positions": session.scalar(select(func.count()).select_from(Position)) or 0,
            "offices": session.scalar(select(func.count()).select_from(Office)) or 0,
            "employees": session.scalar(select(func.count()).select_from(Employee)) or 0,
            "auditLogs": session.scalar(select(func.count()).select_from(AuditLog)) or 0,
        }
    finally:
        session.close()


def _business_state(db):
    return {
        model.__tablename__: [
            dict(row)
            for row in db.execute(
                select(model.__table__).order_by(order_column)
            ).mappings()
        ]
        for model, order_column in BUSINESS_TABLES
    }
