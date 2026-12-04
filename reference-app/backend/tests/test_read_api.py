from app.db.models import AuditLog, Employee
from tests.conftest import client, db  # noqa: F401


def test_health(client):
    resp = client.get("/health")
    assert resp.status_code == 200
    assert resp.json() == {"data": {"status": "ok"}}


def test_list_defaults_and_pagination(client):
    resp = client.get("/employees")
    assert resp.status_code == 200
    data = resp.json()["data"]
    assert data["page"] == 1
    assert data["pageSize"] == 20
    assert data["total"] == 12
    assert len(data["items"]) == 12


def test_list_paginates(client):
    data = client.get("/employees?page=1&pageSize=5").json()["data"]
    assert data["total"] == 12
    assert len(data["items"]) == 5
    assert data["page"] == 1
    data2 = client.get("/employees?page=2&pageSize=5").json()["data"]
    assert len(data2["items"]) == 5
    first_ids = [i["employeeId"] for i in data["items"]]
    second_ids = [i["employeeId"] for i in data2["items"]]
    assert not set(first_ids) & set(second_ids)


def test_list_fixed_sort_order(client):
    items = client.get("/employees?pageSize=100").json()["data"]["items"]
    sorted_by_no = sorted(items, key=lambda x: (x["employeeNo"], x["employeeId"]))
    assert items == sorted_by_no


def test_keyword_matches_name_and_employee_no(client):
    by_name = client.get("/employees?keyword=陈晨&pageSize=100").json()["data"]
    assert by_name["total"] == 2
    by_no = client.get("/employees?keyword=E1005&pageSize=100").json()["data"]
    assert by_no["total"] == 1
    assert by_no["items"][0]["employeeId"] == "emp-005"
    no_result = client.get("/employees?keyword=zzz&pageSize=100").json()["data"]
    assert no_result["total"] == 0
    assert no_result["items"] == []


def test_keyword_strips_whitespace(client):
    data = client.get("/employees?keyword=%20E1005%20&pageSize=100").json()["data"]
    assert data["total"] == 1


def test_keyword_percent_and_underscore_are_literal_substrings(client, db):
    percent_employee = db.get(Employee, "emp-001")
    underscore_employee = db.get(Employee, "emp-002")
    percent_employee.name = "百分%员工"
    underscore_employee.name = "下划_员工"
    db.commit()

    percent = client.get("/employees", params={"keyword": "%", "pageSize": 100})
    underscore = client.get("/employees", params={"keyword": "_", "pageSize": 100})

    assert [item["employeeId"] for item in percent.json()["data"]["items"]] == [
        "emp-001"
    ]
    assert [item["employeeId"] for item in underscore.json()["data"]["items"]] == [
        "emp-002"
    ]


def test_filter_department(client):
    data = client.get("/employees?departmentId=dept-eng&pageSize=100").json()["data"]
    assert data["total"] == 4
    assert all(i["departmentId"] == "dept-eng" for i in data["items"])


def test_filter_status(client):
    data = client.get("/employees?status=ON_LEAVE&pageSize=100").json()["data"]
    assert data["total"] == 2
    assert all(i["status"] == "ON_LEAVE" for i in data["items"])


def test_filter_hire_date_range_inclusive(client):
    data = client.get("/employees?hireDateFrom=2024-01-01&hireDateTo=2024-05-01&pageSize=100").json()["data"]
    expected = {
        e["employeeId"]
        for e in client.get("/employees?pageSize=100").json()["data"]["items"]
        if "2024-01-01" <= e["hireDate"] <= "2024-05-01"
    }
    assert data["total"] == len(expected)
    assert all(i["employeeId"] in expected for i in data["items"])


def test_filter_combined(client):
    data = client.get(
        "/employees?keyword=陈晨&departmentId=dept-ops&pageSize=100"
    ).json()["data"]
    assert data["total"] == 1
    assert data["items"][0]["employeeId"] == "emp-009"


def test_invalid_status_400(client):
    resp = client.get("/employees?status=INVALID")
    assert resp.status_code == 400
    assert resp.json()["error"]["code"] == "INVALID_QUERY"


def test_invalid_date_400(client):
    resp = client.get("/employees?hireDateFrom=not-a-date")
    assert resp.status_code == 400
    assert resp.json()["error"]["code"] == "INVALID_QUERY"


def test_hire_date_range_inverted_400(client):
    resp = client.get("/employees?hireDateFrom=2024-05-01&hireDateTo=2024-01-01")
    assert resp.status_code == 400
    assert resp.json()["error"]["code"] == "INVALID_QUERY"


def test_invalid_page_400(client):
    resp = client.get("/employees?page=0")
    assert resp.status_code == 400


def test_page_size_above_max_400(client):
    resp = client.get("/employees?pageSize=101")
    assert resp.status_code == 400


def test_page_not_integer_unified_400(client):
    resp = client.get("/employees?page=abc")
    assert resp.status_code == 400
    err = resp.json()["error"]
    assert err["code"] == "INVALID_REQUEST"
    assert any("page" in f for f in err["details"]["fields"])


def test_page_size_not_integer_unified_400(client):
    resp = client.get("/employees?pageSize=abc")
    assert resp.status_code == 400
    err = resp.json()["error"]
    assert err["code"] == "INVALID_REQUEST"
    assert any("pageSize" in f for f in err["details"]["fields"])


def test_hire_date_compact_format_rejected_400(client):
    resp = client.get("/employees?hireDateFrom=20240415")
    assert resp.status_code == 400
    assert resp.json()["error"]["code"] == "INVALID_QUERY"


def test_hire_date_invalid_calendar_day_rejected_400(client):
    resp = client.get("/employees?hireDateFrom=2026-02-30")
    assert resp.status_code == 400
    assert resp.json()["error"]["code"] == "INVALID_QUERY"


def test_hire_date_valid_format_accepted(client):
    resp = client.get("/employees?hireDateFrom=2026-01-01")
    assert resp.status_code == 200
    assert resp.json()["data"]["total"] == 0


def test_get_detail(client):
    resp = client.get("/employees/emp-005")
    assert resp.status_code == 200
    body = resp.json()["data"]
    assert body["employeeId"] == "emp-005"
    assert body["employeeNo"] == "E1005"
    assert body["name"] == "陈晨"
    assert body["departmentId"] == "dept-eng"
    assert body["departmentName"] == "工程部"
    assert body["positionId"] == "pos-eng-frontend"
    assert body["positionName"] == "前端工程师"
    assert body["officeId"] == "office-shenzhen"
    assert body["officeName"] == "深圳办公室"
    assert body["status"] == "ACTIVE"
    assert body["employmentType"] == "FULL_TIME"
    assert body["contractEndDate"] is None
    assert body["hireDate"] == "2024-04-15"
    assert body["version"] == 1
    assert body["updatedAt"] == "2026-09-13T00:00:00Z"


def test_get_detail_not_found(client):
    resp = client.get("/employees/emp-999")
    assert resp.status_code == 404
    err = resp.json()["error"]
    assert err["code"] == "EMPLOYEE_NOT_FOUND"
    assert err["details"] == {"employeeId": "emp-999"} or err["details"].get("employeeId") == "emp-999"


def test_reference_departments_stable_order(client):
    data = client.get("/departments").json()["data"]["items"]
    assert [d["departmentId"] for d in data] == sorted(
        (d["departmentId"] for d in data), key=lambda x: x
    )
    assert all(d["active"] is True for d in data)
    key = [(d["name"], d["departmentId"]) for d in data]
    assert key == sorted(key)


def test_reference_positions_by_department(client):
    data = client.get("/departments/dept-eng/positions").json()["data"]["items"]
    assert {p["positionId"] for p in data} == {"pos-eng-backend", "pos-eng-frontend"}
    key = [(p["name"], p["positionId"]) for p in data]
    assert key == sorted(key)
    no_pos = client.get("/departments/dept-fin/positions").json()["data"]["items"]
    assert {p["positionId"] for p in no_pos} == {"pos-fin-accountant", "pos-fin-analyst"}
    key2 = [(p["name"], p["positionId"]) for p in no_pos]
    assert key2 == sorted(key2)
    for p in data + no_pos:
        assert p["active"] is True


def test_reference_positions_dept_not_found(client):
    resp = client.get("/departments/dept-nope/positions")
    assert resp.status_code == 404
    assert resp.json()["error"]["code"] == "DEPARTMENT_NOT_FOUND"


def test_reference_offices_stable_order(client):
    data = client.get("/offices").json()["data"]["items"]
    assert {o["officeId"] for o in data} == {
        "office-guangzhou",
        "office-remote",
        "office-shenzhen",
    }
    key = [(o["name"], o["officeId"]) for o in data]
    assert key == sorted(key)
    assert all(o["active"] is True for o in data)


def test_read_does_not_write(client, db):
    before = db.query(AuditLog).count()
    client.get("/employees?keyword=E1005&pageSize=100")
    client.get("/employees/emp-005")
    assert db.query(AuditLog).count() == before
