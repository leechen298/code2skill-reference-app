# code2skill-reference-app

Employee maintenance demo for Code2Skill. Search the employee list, create a synthetic employee, then use the returned employee number to find the same person and change their assignment. [MIT License](LICENSE).

## Pages

| Browser path | Action |
| --- | --- |
| `/employees` (also accessible from `/`) | Search by name or employee number and filter by department, status and hire date. |
| `/employees/new` | Open the shared form in create mode. Enter a name, hire date and assignment, review the values and confirm. |
| `/employees/{employeeId}/edit` | Load the current assignment and version. Review the changes, confirm and read back the saved record. |

## Architecture

A three-component stack:

- **Frontend**: React + TypeScript + Ant Design 6 + Vite (port 5173)
- **Backend**: Python + FastAPI + SQLite (port 8000)
- **Database**: SQLite (persisted via Docker named volume)

The web pages run on the frontend origin. The following resources are served on the API origin:

1. `GET /health` — Health check
2. `GET /employees` — Employee list with filtering and pagination
3. `GET /employees/{employeeId}` — Employee detail
4. `GET /departments` — Department reference data
5. `GET /departments/{departmentId}/positions` — Position reference data by department
6. `GET /offices` — Office reference data
7. `PATCH /employees/{employeeId}` — Update employee fields with optimistic locking
8. `POST /employees` — Create an employee and return the full record in `data` (HTTP 201)

### Where to find the implementation

- `frontend/src/App.tsx` maps URLs to the employee list or shared form. The page components live in `components/`, typed HTTP calls in `api/`, and form validation and value conversion in `features/employees/` (all under `frontend/src/`).
- `backend/app/api/` handles HTTP input and responses. `backend/app/services/` owns the business rules and write transactions; `assignments.py` validates assignment fields for both creation and updates.
- `backend/app/db/` contains the SQLite models, seed and reset routines. Browser acceptance tests live in `e2e/tests/`.

### Create and update

Creation accepts a flat JSON object. Choose IDs returned by the reference endpoints. This example uses the built-in demo data.

```json
{
  "name": "演示员工",
  "hireDate": "2026-11-24",
  "departmentId": "dept-eng",
  "positionId": "pos-eng-backend",
  "officeId": "office-shenzhen",
  "employmentType": "FULL_TIME"
}
```

The server issues the employee ID and employee number. Record both from the response. Search by employee number, then read the selected employee's detail to obtain the current version. A transfer sends `{"expectedVersion": 1, "changes": {"departmentId": "dept-ops", "positionId": "pos-ops-dispatcher"}}` to the PATCH endpoint using that employee ID and the version just read. After success, GET the same ID to check the resulting department, position and version. The API returns HTTP 409 for a stale version. Fetch the current detail and review the new changes before confirming again.

## Prerequisites

For the one-click demo, install Docker with the Compose plugin. For native development and the test suite, install Python 3.12+ and Node 20+.

## One-Click Start

```bash
cp .env.example .env
docker compose up --build
```

Expected after start:

- Web UI with default ports: [employee list](http://localhost:5173/employees)
- API: `http://localhost:8000`
- Health check: `GET http://localhost:8000/health` returns `{"data":{"status":"ok"}}`

## Local Development (without Docker)

### Backend

Install dependencies (run from repository root in a new shell):

```bash
cd backend && python3 -m venv .venv && . .venv/bin/activate && pip install -e '.[dev]'
```

Start the development server (run from repository root in a new shell):

```bash
cd backend && . .venv/bin/activate && uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

### Frontend

Install dependencies (run from repository root in a new shell):

```bash
cd frontend && npm ci
```

Start the development server (run from repository root in a new shell):

```bash
cd frontend && npm run dev
```

### Demo Data Reset

```bash
./scripts/reset-demo-data.sh
```

Inside Docker Compose:

```bash
COMPOSE=1 ./scripts/reset-demo-data.sh
```

## Environment Variables

| Variable | Default | Description |
| --- | --- | --- |
| `API_PORT` | `8000` | Backend listening port |
| `WEB_PORT` | `5173` | Frontend listening port |
| `DATABASE_URL` | `sqlite:///./data/app.db` | SQLite database connection string |
| `VITE_API_BASE_URL` | `http://localhost:8000` | Base URL for frontend API calls |
| `APP_ENV` | `development` | Application environment |
| `CORS_ORIGINS` | `http://localhost:5173` | Browser CORS origin (comma-separated list) |

Compose reads the root `.env` for published ports and the browser API URL and stores SQLite in its named volume. For local development, export overrides in the terminal that starts the relevant process. Set `CORS_ORIGINS` to the actual web origin if you run the frontend on a different host or port.

## Data Reset

To run the same cases with another Agent, finish the current trial, record its results, then run `./scripts/reset-demo-data.sh` from the repository root. For a Compose deployment use `COMPOSE=1 ./scripts/reset-demo-data.sh`. For a custom local test database, use the same `DATABASE_URL` as the app.

The command restores the bundled seed, removes employees created during the trial, resets every seed employee to their original assignment and version 1, and empties the audit log. Repeating it gives the same starting data. Start the next Agent with the same prompts. For linked cases such as Q06 → Q11, run both before resetting and use the employee number returned in that run.

Seed data totals (as of v1):

- 12 employees (`emp-001` to `emp-012`)
- 3 departments (`dept-eng`, `dept-ops`, `dept-fin`)
- 6 positions (2 per department)
- 3 offices (`office-guangzhou`, `office-shenzhen`, `office-remote`)

## Testing

For a human-led trial of the generated skill in a general-purpose agent, use the [Chinese test prompts, expected replies and business checks](docs/agent-scenario-test-cases.md).

Run tests at each layer:

- Backend: `cd backend && . .venv/bin/activate && pytest`
- Frontend: `cd frontend && npm run test`
- Browser tests: install the local backend and frontend dependencies as above, then run `cd e2e && npm ci && npx playwright install chromium && npm test`. The suite starts local servers against an isolated SQLite database and exercises the employee forms in Chromium.
- Aggregate: `./scripts/run-all-tests.sh` runs backend tests, frontend tests,
  frontend build, then E2E, and exits non-zero if any layer fails.

## Build

```bash
cd frontend && npm run build
```

## Source for skill generation

Use the application code in `frontend/src/` and `backend/app/` to trace the forms, requests, validations and responses. The manifests in `frontend/package.json` and `backend/pyproject.toml` describe their dependencies. Treat the database reset as a test operator command outside the generated employee skill. Keep test cases, reports, local databases and the historical handoff outside the source input for a blind evaluation. Supply the running API address when installing or running the resulting tools.

## Common Troubleshooting

### Port already in use

If the health check port (`API_PORT`, default 8000) or web port (`WEB_PORT`, default 5173) is occupied, change the corresponding variable in `.env` and restart.

If you change the published API port, set `VITE_API_BASE_URL` in `.env` to the corresponding API address (e.g. `http://localhost:18000`) and rebuild the frontend.

### Reset failed or stale data

Run the reset script again:

```bash
./scripts/reset-demo-data.sh
```

If running inside Docker:

```bash
COMPOSE=1 ./scripts/reset-demo-data.sh
```

### Health check semantics

`GET /health` returning `{"data":{"status":"ok"}}` proves the HTTP process is alive and can serve requests. It does not guarantee the SQLite connection is healthy.

### Frontend cannot reach backend

Ensure `VITE_API_BASE_URL` in `.env` matches the backend URL. When running via Docker Compose, the frontend build arg `VITE_API_BASE_URL` defaults to `http://localhost:8000`.
