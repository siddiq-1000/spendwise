from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from datetime import date

from dotenv import load_dotenv
from fastapi import FastAPI, Request
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from sqlalchemy import text

load_dotenv()

from app import auth  # noqa: E402
from app.api import agent, analysis, budgets, dashboard, goals, recovery, sync, transactions  # noqa: E402
from app.config import database_url, project_path  # noqa: E402
from app.database import initialize_database, make_engine, make_session_factory  # noqa: E402

logger = logging.getLogger("spendwise")
PAGE_ROUTES = {"/": "welcome", "/overview": "overview", "/transactions": "transactions", "/budgets": "budgets", "/assistant": "assistant", "/insights": "insights", "/account": "account"}
ROUTE_MANIFEST = {"routes": [{"path": path, "title": page.capitalize()} for path, page in PAGE_ROUTES.items()]}


def create_app(*, db_url: str | None = None, seed_demo: bool = False) -> FastAPI:
    selected_url = db_url or database_url()
    engine = make_engine(selected_url, testing=selected_url.endswith(":memory:") or selected_url == "sqlite://")
    factory = make_session_factory(engine)

    @asynccontextmanager
    async def lifespan(_application: FastAPI):
        initialize_database(engine, factory, seed_on_first_creation=False)
        try:
            yield
        finally:
            engine.dispose()

    app = FastAPI(title="Spendwise", version="2.0.0", docs_url="/api/docs", redoc_url=None, lifespan=lifespan)
    app.state.engine = engine
    app.state.session_factory = factory
    app.state.seed_demo = False
    app.state.templates = Jinja2Templates(directory=str(project_path("app", "templates")))
    dist = project_path("web", "dist")

    @app.middleware("http")
    async def api_security(request: Request, call_next):
        # Custom header makes cookie-authenticated mutations non-simple CORS requests.
        # No cross-origin CORS permission is granted. OAuth callback uses bound state instead.
        if request.url.path.startswith("/api/") and request.method not in {"GET", "HEAD", "OPTIONS"}:
            if request.headers.get("x-spendwise-request") != "1":
                return JSONResponse({"detail": "Request verification failed. Reload the application and try again."}, status_code=403, headers={"Cache-Control": "no-store"})
        length = request.headers.get("content-length", "0")
        if length.isdigit() and int(length) > 13 * 1024 * 1024:
            return JSONResponse({"detail": "Request exceeds the 13 MiB server limit."}, status_code=413)
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        if request.url.path.startswith("/api/"):
            response.headers["Cache-Control"] = "private, no-store"
            response.headers["Vary"] = "Cookie"
        return response

    @app.get("/manus-routes.json", include_in_schema=False)
    def route_manifest():
        return ROUTE_MANIFEST

    @app.get("/static/sample.csv", include_in_schema=False)
    def sample_csv():
        today = date.today()
        body = "\n".join(["description,amount,transaction_date,transaction_type,category", f"Sample grocery purchase,850.00,{today.isoformat()},expense,Food", f"Sample metro recharge,120.00,{today.isoformat()},expense,Transport", ""])
        return Response(body, media_type="text/csv", headers={"Content-Disposition": "attachment; filename=sample.csv"})

    def page_handler(request: Request):
        entry = dist / "index.html"
        if entry.exists():
            return FileResponse(entry, headers={"Cache-Control": "no-cache"})
        return HTMLResponse('<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Spendwise</title><main><h1>Spendwise</h1><p>Your private expense workspace is being prepared. No financial records are shown before sign-in.</p></main></html>', status_code=503)

    for path, page in PAGE_ROUTES.items():
        app.add_api_route(path, page_handler, methods=["GET"], include_in_schema=False, name=f"page_{page}")

    @app.get("/sw.js", include_in_schema=False)
    def service_worker():
        return FileResponse(dist / "sw.js", media_type="application/javascript", headers={"Cache-Control": "no-cache", "Service-Worker-Allowed": "/"})

    @app.get("/manifest.webmanifest", include_in_schema=False)
    def pwa_manifest():
        return FileResponse(dist / "manifest.webmanifest", media_type="application/manifest+json", headers={"Cache-Control": "no-cache"})

    @app.get("/brand-mark.svg", include_in_schema=False)
    def brand_mark():
        return FileResponse(dist / "brand-mark.svg", media_type="image/svg+xml", headers={"Cache-Control": "no-cache"})

    app.include_router(auth.router)
    for router in (dashboard.router, transactions.router, budgets.router, goals.router, analysis.router, agent.router, sync.router, recovery.router):
        app.include_router(router)
    app.mount("/assets", StaticFiles(directory=str(dist / "assets"), check_dir=False), name="assets")
    # Fixed PWA icons are public assets only, never authenticated responses.
    app.mount("/icons", StaticFiles(directory=str(dist / "icons"), check_dir=False), name="icons")
    app.mount("/static", StaticFiles(directory=str(project_path("app", "static")), check_dir=False), name="static")

    @app.exception_handler(Exception)
    async def safe_unexpected_error(request: Request, exc: Exception):
        logger.exception("Unhandled request error at %s", request.url.path, exc_info=exc)
        return JSONResponse(status_code=500, content={"detail": "Something went wrong while processing the request. Please retry."}, headers={"Cache-Control": "private, no-store"})

    @app.get("/api/health/database", include_in_schema=False)
    def database_readiness():
        try:
            with engine.connect() as connection:
                connection.execute(text("SELECT 1 FROM app_meta LIMIT 1"))
            return {"status": "ok"}
        except Exception:
            return JSONResponse(status_code=503, content={"status": "unavailable"})

    return app


app = create_app()
