from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app.core.database import engine
from app.routers import auth

app = FastAPI(title="SudaPay API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)


@app.get("/health")
def health():
    with engine.connect() as conn:
        db_ok = conn.execute(text("SELECT 1")).scalar() == 1
    return {"status": "ok", "database": "connected" if db_ok else "error"}