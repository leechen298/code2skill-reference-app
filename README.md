# Code2Skill Reference App

An employee maintenance application and a shared test suite for evaluating the skills generated from it.

| Directory | Contents |
| --- | --- |
| [`reference-app/`](reference-app/README.md) | React frontend, FastAPI backend, Compose setup, SQLite seed and reset, and automated application tests. |
| [`agent-validation/`](agent-validation/README.md) | Generated skill packages, Agent and Harness demos, reusable test prompts and expected outcomes, and records of actual runs. |

## Run the reference app

```bash
cd reference-app
test -f .env || cp .env.example .env
docker compose up --build
```

On first startup, the backend initializes an empty SQLite database with 12 example employees. [Employee list](http://localhost:5173/employees) · [Reset instructions](reference-app/README.md#data-reset)

## Validate a generated skill

Use [`reference-app/frontend/src/`](reference-app/frontend/src/) and [`reference-app/backend/app/`](reference-app/backend/app/) as the source for skill generation. The [validation guide](agent-validation/README.md) shows how to run the same cases across hosts and record outcomes. For a blind evaluation, give the agent the prompt for the current case and keep the other validation materials with the evaluator.

[MIT License](LICENSE)
