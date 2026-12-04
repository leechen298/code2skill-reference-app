from sqlalchemy import func, select

from app.db.models import AuditLog, Employee
from tests.conftest import client, db  # noqa: F401

EMPTY = object()


def _detail(client, employee_id):
    return client.get(f"/employees/{employee_id}").json()["data"]


def _audit_count(db):
    return db.scalar(select(func.count()).select_from(AuditLog)) or 0


def _employee_row(db, employee_id):
    return db.get(Employee, employee_id)


# ---------- P2: successful unique transfer ----------


def test_p2_successful_transfer(client, db):
    before = _audit_count(db)
    detail = _detail(client, "emp-005")
    assert detail["version"] == 1

    resp = client.patch(
        "/employees/emp-005",
        json={
            "expectedVersion": 1,
            "changes": {
                "departmentId": "dept-ops",
                "positionId": "pos-ops-dispatcher",
                "officeId": "office-guangzhou",
                "employmentType": "CONTRACTOR",
                "contractEndDate": "2027-09-30",
            },
        },
    )
    assert resp.status_code == 200
    body = resp.json()["data"]
    assert body["employeeId"] == "emp-005"
    assert body["departmentId"] == "dept-ops"
    assert body["departmentName"] == "运营部"
    assert body["positionId"] == "pos-ops-dispatcher"
    assert body["positionName"] == "调度专员"
    assert body["officeId"] == "office-guangzhou"
    assert body["officeName"] == "广州办公室"
    assert body["employmentType"] == "CONTRACTOR"
    assert body["contractEndDate"] == "2027-09-30"
    assert body["hireDate"] == "2024-04-15"
    assert body["version"] == 2

    readback = client.get("/employees/emp-005").json()["data"]
    assert readback == body

    row = _employee_row(db, "emp-005")
    assert row.version == 2
    assert row.departmentId == "dept-ops"
    assert row.positionId == "pos-ops-dispatcher"
    assert row.officeId == "office-guangzhou"
    assert row.employmentType == "CONTRACTOR"
    assert str(row.contractEndDate) == "2027-09-30"

    audits = db.scalars(select(AuditLog).where(AuditLog.employeeId == "emp-005")).all()
    assert len(audits) == 1
    audit = audits[0]
    assert audit.versionBefore == 1
    assert audit.versionAfter == 2
    assert audit.expectedVersion == 1
    assert audit.actor == "demo-user"
    assert audit.before["departmentId"] == "dept-eng"
    assert audit.after["departmentId"] == "dept-ops"
    assert audit.changes["contractEndDate"] == "2027-09-30"
    assert _audit_count(db) == before + 1


# ---------- partial changes keep existing values ----------


def test_partial_changes_preserve_others(client, db):
    resp = client.patch(
        "/employees/emp-001",
        json={"expectedVersion": 1, "changes": {"positionId": "pos-eng-frontend"}},
    )
    assert resp.status_code == 200
    body = resp.json()["data"]
    assert body["departmentId"] == "dept-eng"
    assert body["positionId"] == "pos-eng-frontend"
    assert body["officeId"] == "office-shenzhen"
    assert body["employmentType"] == "FULL_TIME"
    assert body["contractEndDate"] is None
    assert body["version"] == 2


def test_explicit_null_contract_end_allowed_for_part_time(client, db):
    # emp-010 PART_TIME, null end date; employmentType change keeps the request a
    # real modification while contractEndDate stays explicitly null.
    resp = client.patch(
        "/employees/emp-010",
        json={
            "expectedVersion": 1,
            "changes": {"employmentType": "FULL_TIME", "contractEndDate": None},
        },
    )
    assert resp.status_code == 200
    body = resp.json()["data"]
    assert body["employmentType"] == "FULL_TIME"
    assert body["contractEndDate"] is None


def test_noop_changes_rejected(client, db):
    before = _audit_count(db)
    # emp-003: dept-ops / pos-ops-dispatcher / office-guangzhou / PART_TIME / null
    resp = client.patch(
        "/employees/emp-003",
        json={
            "expectedVersion": 1,
            "changes": {
                "departmentId": "dept-ops",
                "positionId": "pos-ops-dispatcher",
                "officeId": "office-guangzhou",
                "employmentType": "PART_TIME",
                "contractEndDate": None,
            },
        },
    )
    assert resp.status_code == 422
    assert resp.json()["error"]["code"] == "INVALID_CHANGES"
    row = _employee_row(db, "emp-003")
    assert row.version == 1
    assert _audit_count(db) == before


def test_noop_subset_rejected(client, db):
    before = _audit_count(db)
    resp = client.patch(
        "/employees/emp-003",
        json={"expectedVersion": 1, "changes": {"officeId": "office-guangzhou"}},
    )
    assert resp.status_code == 422
    assert resp.json()["error"]["code"] == "INVALID_CHANGES"
    assert _employee_row(db, "emp-003").version == 1
    assert _audit_count(db) == before


def test_noop_contract_end_date_normalized(client, db):
    # emp-007 CONTRACTOR with contractEndDate 2027-03-31; same date string is a no-op
    before = _audit_count(db)
    resp = client.patch(
        "/employees/emp-007",
        json={"expectedVersion": 1, "changes": {"contractEndDate": "2027-03-31"}},
    )
    assert resp.status_code == 422
    assert resp.json()["error"]["code"] == "INVALID_CHANGES"
    assert _employee_row(db, "emp-007").version == 1
    assert _audit_count(db) == before


def test_partial_noop_with_real_change_succeeds(client, db):
    # mixed changes: one field equal to current value, one real change -> 200
    resp = client.patch(
        "/employees/emp-003",
        json={
            "expectedVersion": 1,
            "changes": {"officeId": "office-guangzhou", "employmentType": "FULL_TIME"},
        },
    )
    assert resp.status_code == 200
    body = resp.json()["data"]
    assert body["officeId"] == "office-guangzhou"
    assert body["employmentType"] == "FULL_TIME"
    assert body["version"] == 2


# ---------- 400 INVALID_REQUEST ----------


def test_patch_invalid_json(client, db):
    before = _audit_count(db)
    resp = client.patch(
        "/employees/emp-005", content=b"not json", headers={"Content-Type": "application/json"}
    )
    assert resp.status_code == 400
    assert resp.json()["error"]["code"] == "INVALID_REQUEST"
    assert _employee_row(db, "emp-005").version == 1
    assert _audit_count(db) == before


def test_patch_missing_top_level_fields(client, db):
    resp = client.patch("/employees/emp-005", json={"expectedVersion": 1})
    assert resp.status_code == 400
    assert resp.json()["error"]["code"] == "INVALID_REQUEST"

    resp = client.patch("/employees/emp-005", json={"changes": {}})
    assert resp.status_code == 400
    assert resp.json()["error"]["code"] == "INVALID_REQUEST"


def test_patch_expected_version_invalid(client, db):
    for bad in (0, -1, True, "1", None, 1.5):
        resp = client.patch(
            "/employees/emp-005",
            json={"expectedVersion": bad, "changes": {"positionId": "pos-eng-frontend"}},
        )
        assert resp.status_code == 400, f"expectedVersion={bad!r} should be 400"
        assert resp.json()["error"]["code"] == "INVALID_REQUEST"


def test_patch_changes_not_object(client, db):
    resp = client.patch(
        "/employees/emp-005",
        json={"expectedVersion": 1, "changes": ["positionId"]},
    )
    assert resp.status_code == 422
    assert resp.json()["error"]["code"] == "INVALID_CHANGES"


# ---------- 404 ----------


def test_patch_employee_not_found(client):
    resp = client.patch("/employees/emp-999", json={"expectedVersion": 1, "changes": {"positionId": "pos-eng-frontend"}})
    assert resp.status_code == 404
    assert resp.json()["error"]["code"] == "EMPLOYEE_NOT_FOUND"


# ---------- 422 INVALID_CHANGES ----------


def test_patch_empty_changes(client, db):
    resp = client.patch("/employees/emp-005", json={"expectedVersion": 1, "changes": {}})
    assert resp.status_code == 422
    assert resp.json()["error"]["code"] == "INVALID_CHANGES"
    assert _employee_row(db, "emp-005").version == 1


def test_patch_unknown_field(client, db):
    resp = client.patch(
        "/employees/emp-005",
        json={"expectedVersion": 1, "changes": {"name": "改名"}},
    )
    assert resp.status_code == 422
    assert resp.json()["error"]["code"] == "INVALID_CHANGES"
    assert "name" in resp.json()["error"]["details"]["fields"]
    assert _employee_row(db, "emp-005").version == 1


def test_patch_read_only_status_rejected(client, db):
    resp = client.patch(
        "/employees/emp-005",
        json={"expectedVersion": 1, "changes": {"status": "INACTIVE"}},
    )
    assert resp.status_code == 422
    assert resp.json()["error"]["code"] == "INVALID_CHANGES"
    assert _employee_row(db, "emp-005").version == 1


def test_patch_expected_version_string_wrapped(client, db):
    resp = client.patch("/employees/emp-005", json={"expectedVersion": "1", "changes": {"positionId": "pos-eng-frontend"}})
    assert resp.status_code == 400


def test_patch_invalid_employment_type(client, db):
    resp = client.patch(
        "/employees/emp-005",
        json={"expectedVersion": 1, "changes": {"employmentType": "INTERN"}},
    )
    assert resp.status_code == 422
    assert resp.json()["error"]["code"] == "INVALID_CHANGES"


def test_employment_type_non_string_422(client, db):
    before = _audit_count(db)
    for bad in ({}, [], 123, None, True):
        resp = client.patch(
            "/employees/emp-003",
            json={"expectedVersion": 1, "changes": {"employmentType": bad}},
        )
        assert resp.status_code == 422, f"employmentType={bad!r} should be 422"
        err = resp.json()["error"]
        assert err["code"] == "INVALID_CHANGES"
    assert _employee_row(db, "emp-003").version == 1
    assert _audit_count(db) == before


def test_contract_end_date_strict_format(client, db):
    before = _audit_count(db)
    for bad in ("", "20270930", "2026-02-30", "2027-W14-1"):
        resp = client.patch(
            "/employees/emp-003",
            json={"expectedVersion": 1, "changes": {"contractEndDate": bad}},
        )
        assert resp.status_code == 422, f"contractEndDate={bad!r} should be 422"
        assert resp.json()["error"]["code"] == "INVALID_CHANGES"
    assert _employee_row(db, "emp-003").version == 1
    assert _audit_count(db) == before


def test_inactive_office_reference_rejected(client, db):
    from app.db.models import Office

    office = db.get(Office, "office-remote")
    office.active = False
    db.commit()

    before = _audit_count(db)
    resp = client.patch(
        "/employees/emp-003",
        json={"expectedVersion": 1, "changes": {"officeId": "office-remote"}},
    )
    assert resp.status_code == 422
    err = resp.json()["error"]
    assert err["code"] == "INVALID_REFERENCE"
    assert err["details"]["officeId"] == "office-remote"
    assert _employee_row(db, "emp-003").version == 1
    assert _audit_count(db) == before

    ok = client.patch(
        "/employees/emp-003",
        json={"expectedVersion": 1, "changes": {"officeId": "office-shenzhen"}},
    )
    assert ok.status_code == 200
    assert ok.json()["data"]["officeId"] == "office-shenzhen"


def test_inactive_department_reference_rejected(client, db):
    from app.db.models import Department

    dept = db.get(Department, "dept-ops")
    dept.active = False
    db.commit()

    resp = client.patch(
        "/employees/emp-001",
        json={
            "expectedVersion": 1,
            "changes": {"departmentId": "dept-ops", "positionId": "pos-eng-backend"},
        },
    )
    assert resp.status_code == 422
    err = resp.json()["error"]
    assert err["code"] == "INVALID_REFERENCE"
    assert err["details"]["departmentId"] == "dept-ops"
    assert _employee_row(db, "emp-001").departmentId == "dept-eng"


def test_inactive_position_reference_rejected(client, db):
    from app.db.models import Position

    pos = db.get(Position, "pos-ops-dispatcher")
    pos.active = False
    db.commit()

    resp = client.patch(
        "/employees/emp-001",
        json={
            "expectedVersion": 1,
            "changes": {"departmentId": "dept-ops", "positionId": "pos-ops-dispatcher"},
        },
    )
    assert resp.status_code == 422
    err = resp.json()["error"]
    assert err["code"] == "INVALID_REFERENCE"
    assert err["details"]["positionId"] == "pos-ops-dispatcher"


def test_inactive_current_office_not_touched_is_allowed(client, db):
    # emp-010's current office is office-remote; make it inactive and change a
    # different field without touching officeId -> must succeed.
    from app.db.models import Office

    office = db.get(Office, "office-remote")
    office.active = False
    db.commit()

    resp = client.patch(
        "/employees/emp-010",
        json={"expectedVersion": 1, "changes": {"employmentType": "FULL_TIME"}},
    )
    assert resp.status_code == 200
    body = resp.json()["data"]
    assert body["officeId"] == "office-remote"
    assert body["employmentType"] == "FULL_TIME"


def test_patch_invalid_contract_end_date_format(client, db):
    resp = client.patch(
        "/employees/emp-005",
        json={"expectedVersion": 1, "changes": {"contractEndDate": "2027/09/30"}},
    )
    assert resp.status_code == 422
    assert resp.json()["error"]["code"] == "INVALID_CHANGES"


# ---------- 422 INVALID_REFERENCE ----------


def test_patch_invalid_department(client, db):
    resp = client.patch(
        "/employees/emp-005",
        json={"expectedVersion": 1, "changes": {"departmentId": "dept-nope"}},
    )
    assert resp.status_code == 422
    assert resp.json()["error"]["code"] == "INVALID_REFERENCE"


def test_patch_invalid_position(client, db):
    resp = client.patch(
        "/employees/emp-005",
        json={"expectedVersion": 1, "changes": {"positionId": "pos-nope"}},
    )
    assert resp.status_code == 422
    assert resp.json()["error"]["code"] == "INVALID_REFERENCE"


def test_patch_invalid_office(client, db):
    resp = client.patch(
        "/employees/emp-005",
        json={"expectedVersion": 1, "changes": {"officeId": "office-nope"}},
    )
    assert resp.status_code == 422
    assert resp.json()["error"]["code"] == "INVALID_REFERENCE"


# ---------- 422 POSITION_NOT_IN_DEPARTMENT (P4) ----------


def test_p4_position_not_in_department(client, db):
    before = _audit_count(db)
    resp = client.patch(
        "/employees/emp-005",
        json={
            "expectedVersion": 1,
            "changes": {"departmentId": "dept-ops", "positionId": "pos-eng-backend"},
        },
    )
    assert resp.status_code == 422
    err = resp.json()["error"]
    assert err["code"] == "POSITION_NOT_IN_DEPARTMENT"
    assert err["details"]["departmentId"] == "dept-ops"
    assert err["details"]["positionId"] == "pos-eng-backend"
    assert _employee_row(db, "emp-005").version == 1
    assert _employee_row(db, "emp-005").departmentId == "dept-eng"
    assert _audit_count(db) == before


# ---------- 422 CONTRACT_END_DATE_REQUIRED (P6) ----------


def test_p6_contractor_missing_end_date(client, db):
    before = _audit_count(db)
    resp = client.patch(
        "/employees/emp-001",
        json={
            "expectedVersion": 1,
            "changes": {"employmentType": "CONTRACTOR"},
        },
    )
    assert resp.status_code == 422
    assert resp.json()["error"]["code"] == "CONTRACT_END_DATE_REQUIRED"
    assert _employee_row(db, "emp-001").version == 1
    assert _employee_row(db, "emp-001").employmentType == "FULL_TIME"
    assert _audit_count(db) == before


def test_patch_noncontractor_must_not_have_end_date(client, db):
    resp = client.patch(
        "/employees/emp-007",
        json={
            "expectedVersion": 1,
            "changes": {"employmentType": "FULL_TIME"},
        },
    )
    assert resp.status_code == 422
    assert resp.json()["error"]["code"] == "INVALID_CHANGES"
    assert _employee_row(db, "emp-007").employmentType == "CONTRACTOR"
    assert _employee_row(db, "emp-007").version == 1


def test_patch_final_state_validation_not_only_changed_fields(client, db):
    # emp-009 is CONTRACTOR; passing department change must still validate final state
    resp = client.patch(
        "/employees/emp-009",
        json={
            "expectedVersion": 1,
            "changes": {"departmentId": "dept-fin", "positionId": "pos-fin-analyst"},
        },
    )
    assert resp.status_code == 200
    assert resp.json()["data"]["departmentId"] == "dept-fin"


# ---------- 409 VERSION_CONFLICT (P7) ----------


def test_p7_stale_version_conflict(client, db):
    before = _audit_count(db)
    detail = _detail(client, "emp-002")
    n = detail["version"]

    ok = client.patch(
        "/employees/emp-002",
        json={
            "expectedVersion": n,
            "changes": {"officeId": "office-shenzhen"},
        },
    )
    assert ok.status_code == 200
    assert ok.json()["data"]["version"] == n + 1

    resp = client.patch(
        "/employees/emp-002",
        json={
            "expectedVersion": n,
            "changes": {"officeId": "office-remote"},
        },
    )
    assert resp.status_code == 409
    err = resp.json()["error"]
    assert err["code"] == "VERSION_CONFLICT"
    assert err["details"]["employeeId"] == "emp-002"
    assert err["details"]["expectedVersion"] == n
    assert err["details"]["currentVersion"] == n + 1

    readback = _detail(client, "emp-002")
    assert readback["version"] == n + 1
    assert readback["officeId"] == "office-shenzhen"

    audits = db.scalars(select(AuditLog).where(AuditLog.employeeId == "emp-002")).all()
    assert len(audits) == 1
    assert _audit_count(db) == before + 1


def test_patch_conflict_on_outdated_expected(client, db):
    resp = client.patch(
        "/employees/emp-005",
        json={"expectedVersion": 5, "changes": {"officeId": "office-remote"}},
    )
    assert resp.status_code == 409
    err = resp.json()["error"]
    assert err["code"] == "VERSION_CONFLICT"
    assert err["details"]["employeeId"] == "emp-005"
    assert err["details"]["expectedVersion"] == 5
    assert err["details"]["currentVersion"] == 1


# ---------- success exactly once: version +1 and one audit per PATCH ----------


def test_two_updates_two_versions_two_audits(client, db):
    before = _audit_count(db)
    for i, changes in enumerate(
        [
            {"positionId": "pos-eng-frontend"},
            {"officeId": "office-remote"},
        ],
        start=1,
    ):
        resp = client.patch(
            "/employees/emp-001",
            json={"expectedVersion": i, "changes": changes},
        )
        assert resp.status_code == 200
        assert resp.json()["data"]["version"] == i + 1
    row = _employee_row(db, "emp-001")
    assert row.version == 3
    audits = db.scalars(
        select(AuditLog).where(AuditLog.employeeId == "emp-001").order_by(AuditLog.createdAt)
    ).all()
    assert len(audits) == 2
    assert [a.versionBefore for a in audits] == [1, 2]
    assert [a.versionAfter for a in audits] == [2, 3]
    assert _audit_count(db) == before + 2
