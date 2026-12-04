from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.services.reference import list_departments, list_offices, list_positions_for_department

router = APIRouter()


@router.get("/departments")
def read_departments(db: Session = Depends(get_db)):
    return {"data": {"items": list_departments(db)}}


@router.get("/departments/{departmentId}/positions")
def read_positions(departmentId: str, db: Session = Depends(get_db)):
    return {"data": {"items": list_positions_for_department(db, departmentId)}}


@router.get("/offices")
def read_offices(db: Session = Depends(get_db)):
    return {"data": {"items": list_offices(db)}}