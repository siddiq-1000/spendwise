from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from datetime import date

from dotenv import load_dotenv
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from sqlalchemy import text

load_dotenv()

from app.api import agent, analysis, budgets, dashboard, transactions  # noqa: E402
from app.config import database_url, project_path  # noqa: E402
from app.database import initialize_database, make_engine, make_session_factory  # noqa: E402

logger = logging.getLogger("spendwise")
PAGE_ROUTES = {"/": "dashboard", "/transactions": "transactions", "/budgets": "budgets", "/assistant": "assistant", "/insights": "insights"}
ROUTE_MANIFEST = {"routes": [
    {"path": "/", "title": "Dashboard"},
    {"path": "/transactions", "title": "Transactions"},
    {"path": "/budgets", "title": "Budgets"},
    {"path": "/assistant", "title": "AI assistant"},
    {"path": "/insights", "title": "Insights"},
]}


def create_app(*, db_url: str | None = None, seed_demo: bool = True) -> FastAPI:
    selected_url = db_url or database_url()
    engine = make_engine(selected_url, testing=selected_url.endswith(":memory:") or selected_url == "sqlite://")
    factory = make_session_factory(engine)

    @asynccontextmanager
    async def lifespan(_application: FastAPI):
        initialize_database(engine, factory, seed_on_first_creation=seed_demo)
        try:
            yield
        finally:
            engine.dispose()

    app = FastAPI(title="Spendwise", version="1.0.0", docs_url="/api/docs", redoc_url=None, lifespan=lifespan)
    app.state.engine = engine
    app.state.session_factory = factory
    app.state.seed_demo = seed_demo
    templates = Jinja2Templates(directory=str(project_path("app", "templates")))
    app.state.templates = templates

    @app.get("/manus-routes.json", include_in_schema=False)
    def route_manifest():
        return ROUTE_MANIFEST

    @app.get("/static/sample.csv", include_in_schema=False)
    def sample_csv():
        today = date.today()
        sample_date = today.replace(day=min(today.day, 28)).isoformat()
        body = "\n".join([
            "description,amount,transaction_date,transaction_type,category",
            f"Sample grocery purchase,850.00,{sample_date},expense,Food",
            f"Sample metro recharge,120.00,{sample_date},expense,Transport",
            "",
        ])
        return Response(body, media_type="text/csv", headers={"Content-Disposition": "attachment; filename=sample.csv"})

    def page_handler(page: str):
        def handler(request: Request):
            return templates.TemplateResponse(request=request, name="index.html", context={"page": page, "request": request})
        return handler

    for path, page in PAGE_ROUTES.items():
        app.add_api_route(path, page_handler(page), methods=["GET"], include_in_schema=False, name=f"page_{page}")

    app.include_router(dashboard.router)
    app.include_router(transactions.router)
    app.include_router(budgets.router)
    app.include_router(analysis.router)
    app.include_router(agent.router)
    app.mount("/static", StaticFiles(directory=str(project_path("app", "static")), check_dir=False), name="static")

    @app.exception_handler(Exception)
    async def safe_unexpected_error(request: Request, exc: Exception):
        logger.exception("Unhandled request error at %s", request.url.path, exc_info=exc)
        return JSONResponse(status_code=500, content={"detail": "Something went wrong while processing the request. Please retry."})

    @app.get("/api/health/database", include_in_schema=False)
    def database_readiness():
        try:
            with engine.connect() as connection:
                connection.execute(text("SELECT 1"))
            return {"status": "ok"}
        except Exception:
            return JSONResponse(status_code=503, content={"status": "unavailable"})

    return app


app = create_app()
