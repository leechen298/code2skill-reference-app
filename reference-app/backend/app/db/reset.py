from app.config import DATABASE_URL, SEED_UPDATED_AT
from app.db.seed import create_tables, reset_demo_data
from app.db.session import SessionLocal

SEED_UPDATED_AT_DT = SEED_UPDATED_AT


def main() -> int:
    create_tables()
    db = SessionLocal()
    try:
        result = reset_demo_data(db)
    finally:
        db.close()
    print(f"Reset demo data on {DATABASE_URL}")
    print(result)
    print(f"seed updatedAt fixed at {SEED_UPDATED_AT_DT}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())