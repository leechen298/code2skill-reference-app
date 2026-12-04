import re

import pytest
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

import app.services.creates as create_service
from app.db.models import AuditLog, Department, Employee, Office
from app.services.creates import create_employee
from tests.conftest import client, db  # noqa: F401


def _payload(**overrides):
    payload = {
        "name": "测试员工",
        "hireDate": "2026-11-24",
        "departmentId": "dept-eng",
        "positionId": "pos-eng-backend",
        "officeId": "office-shenzhen",
        "employmentType": "FULL_TIME",
    }
    payload.update(overrides)
    return payload


def _counts(db):
    return {
        "employees": db.scalar(select(func.count()).select_from(Employee)) or 0,
        "auditLogs": db.scalar(select(func.count()).select_from(AuditLog)) or 0,
    }


def test_create_employee_returns_201_and_can_be_read_and_searched(client, db):
    before = _counts(db)

    response = client.post("/employees", json=_payload())

    assert response.status_code == 201
    created = response.json()["data"]
    assert re.fullmatch(r"emp-[0-9a-f]+", created["employeeId"])
    assert re.fullmatch(r"E[0-9A-F]+", created["employeeNo"])
    assert created["name"] == "测试员工"
    assert created["hireDate"] == "2026-11-24"
    assert created["departmentId"] == "dept-eng"
    assert created["departmentName"] == "工程部"
    assert created["positionId"] == "pos-eng-backend"
    assert created["positionName"] == "后端工程师"
    assert created["officeId"] == "office-shenzhen"
    assert created["officeName"] == "深圳办公室"
    assert created["status"] == "ACTIVE"
    assert created["employmentType"] == "FULL_TIME"
    assert created["contractEndDate"] is None
    assert created["version"] == 1
    assert created["updatedAt"].endswith("Z")

    readback = client.get(f"/employees/{created['employeeId']}")
    assert readback.status_code == 200
    assert readback.json()["data"] == created

    search = client.get("/employees", params={"keyword": created["employeeNo"]})
    assert search.status_code == 200
    assert search.json()["data"]["total"] == 1
    assert search.json()["data"]["items"][0]["employeeId"] == created["employeeId"]

    assert _counts(db) == {
        "employees": before["employees"] + 1,
        "auditLogs": before["auditLogs"] + 1,
    }
    audit = db.scalar(select(AuditLog).where(AuditLog.employeeId == created["employeeId"]))
    assert audit.before == {}
    assert audit.expectedVersion == 0
    assert audit.versionBefore == 0
    assert audit.versionAfter == 1
    assert audit.after["employeeId"] == created["employeeId"]
    assert audit.after["employeeNo"] == created["employeeNo"]


def test_create_then_patch_same_server_issued_employee_id(client, db):
    created_response = client.post("/employees", json=_payload(name="创建后编辑"))
    assert created_response.status_code == 201
    created = created_response.json()["data"]

    updated_response = client.patch(
        f"/employees/{created['employeeId']}",
        json={
            "expectedVersion": created["version"],
            "changes": {
                "departmentId": "dept-ops",
                "positionId": "pos-ops-dispatcher",
                "officeId": "office-guangzhou",
            },
        },
    )

    assert updated_response.status_code == 200
    updated = updated_response.json()["data"]
    assert updated["employeeId"] == created["employeeId"]
    assert updated["employeeNo"] == created["employeeNo"]
    assert updated["version"] == 2
    assert updated["departmentId"] == "dept-ops"
    assert updated["positionId"] == "pos-ops-dispatcher"

    audits = db.scalars(
        select(AuditLog)
        .where(AuditLog.employeeId == created["employeeId"])
        .order_by(AuditLog.versionAfter)
    ).all()
    assert [(a.versionBefore, a.versionAfter) for a in audits] == [(0, 1), (1, 2)]


def test_create_issues_unique_identifiers_for_equivalent_inputs(client):
    first = client.post("/employees", json=_payload()).json()["data"]
    second = client.post("/employees", json=_payload()).json()["data"]

    assert first["employeeId"] != second["employeeId"]
    assert first["employeeNo"] != second["employeeNo"]


def test_create_contractor_with_end_date(client):
    response = client.post(
        "/employees",
        json=_payload(
            employmentType="CONTRACTOR",
            contractEndDate="2027-11-30",
        ),
    )

    assert response.status_code == 201
    assert response.json()["data"]["contractEndDate"] == "2027-11-30"


def test_create_missing_required_field_is_400_and_zero_write(client, db):
    before = _counts(db)
    payload = _payload()
    del payload["name"]

    response = client.post("/employees", json=payload)

    assert response.status_code == 400
    assert response.json()["error"]["code"] == "INVALID_REQUEST"
    assert _counts(db) == before


@pytest.mark.parametrize(
    "overrides",
    [
        {"employeeNo": "caller-owned"},
        {"name": ""},
        {"name": []},
        {"hireDate": "20261124"},
        {"hireDate": "2026-02-30"},
        {"employmentType": []},
        {"employmentType": "CONTRACTOR"},
        {"employmentType": "CONTRACTOR", "contractEndDate": ""},
        {"employmentType": "FULL_TIME", "contractEndDate": "2027-11-30"},
        {"departmentId": "dept-nope"},
        {"departmentId": "dept-ops", "positionId": "pos-eng-backend"},
    ],
)
def test_create_invalid_payload_is_422_and_zero_write(client, db, overrides):
    before = _counts(db)

    response = client.post("/employees", json=_payload(**overrides))

    assert response.status_code == 422
    assert response.json()["error"]["code"] in {
        "INVALID_CHANGES",
        "INVALID_REFERENCE",
        "POSITION_NOT_IN_DEPARTMENT",
        "CONTRACT_END_DATE_REQUIRED",
    }
    assert _counts(db) == before


def test_create_rejects_inactive_new_references(client, db):
    department = db.get(Department, "dept-eng")
    office = db.get(Office, "office-shenzhen")
    department.active = False
    office.active = False
    db.commit()
    before = _counts(db)

    response = client.post("/employees", json=_payload())

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "INVALID_REFERENCE"
    assert _counts(db) == before


def test_create_commit_failure_rolls_back_employee_and_audit(db, monkeypatch):
    before = _counts(db)

    def fail_commit(self, *args, **kwargs):
        raise RuntimeError("simulated commit failure")

    monkeypatch.setattr(Session, "commit", fail_commit)
    with pytest.raises(RuntimeError, match="simulated commit failure"):
        create_employee(db, _payload())

    db.rollback()
    assert _counts(db) == before


def test_create_retries_a_real_employee_identity_collision(client, monkeypatch):
    existing = client.post("/employees", json=_payload(name="占用标识")).json()["data"]
    issued = iter(
        [
            (existing["employeeId"], existing["employeeNo"]),
            ("emp-abcdef0123456789abcd", "EABCDEF012345"),
        ]
    )
    monkeypatch.setattr(create_service, "new_employee_identity", lambda: next(issued))

    response = client.post("/employees", json=_payload(name="冲突后创建"))

    assert response.status_code == 201
    created = response.json()["data"]
    assert created["employeeId"] == "emp-abcdef0123456789abcd"
    assert created["employeeNo"] == "EABCDEF012345"


def test_create_does_not_retry_unrelated_integrity_error(db, monkeypatch):
    issued = []

    def issue_identity():
        issued.append(1)
        return "emp-abcdef0123456789abcd", "EABCDEF012345"

    def fail_flush(self, *args, **kwargs):
        raise IntegrityError("INSERT", {}, RuntimeError("foreign key failure"))

    monkeypatch.setattr(create_service, "new_employee_identity", issue_identity)
    monkeypatch.setattr(Session, "flush", fail_flush)
    before = _counts(db)

    with pytest.raises(IntegrityError):
        create_employee(db, _payload())

    assert len(issued) == 1
    assert _counts(db) == before
