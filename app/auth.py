from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import secrets
import time
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from urllib.parse import urlencode, urlsplit

import httpx
import jwt
from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import RedirectResponse
from sqlalchemy import update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models import Account, OAuthNonce

COOKIE = "webdev_app_session"
NONCE_COOKIE = "spendwise_oauth_nonce"
_LOCAL_FALLBACK_SECRET = secrets.token_urlsafe(32)
router = APIRouter(prefix="/api/auth", tags=["account"])


@dataclass(frozen=True)
class Principal:
    id: str
    name: str


def _is_oauth_configured() -> bool:
    keys = ("MANUS_PROJECT_ID", "MANUS_OAUTH_PORTAL_URL", "MANUS_OAUTH_API_URL", "MANUS_JWT_SECRET")
    return all(os.getenv(key, "") for key in keys)


def _local_settings() -> tuple[str, str]:
    return "local", os.getenv("SPENDWISE_LOCAL_SECRET") or _LOCAL_FALLBACK_SECRET


def _settings() -> tuple[str, str, str, str]:
    keys = ("MANUS_PROJECT_ID", "MANUS_OAUTH_PORTAL_URL", "MANUS_OAUTH_API_URL", "MANUS_JWT_SECRET")
    values = tuple(os.getenv(key, "") for key in keys)
    if not all(values):
        raise HTTPException(503, "Account sign-in is not configured on this server.")
    return values  # type: ignore[return-value]


def _rpc(base: str, method: str, payload: dict) -> dict:
    try:
        response = httpx.post(f"{base.rstrip('/')}/webdev.v1.WebDevAuthPublicService/{method}", json=payload, timeout=15)
        response.raise_for_status()
        data = response.json()
        if not isinstance(data, dict) or data.get("error"):
            raise ValueError("Invalid identity response")
        return data
    except (httpx.HTTPError, ValueError) as exc:
        raise HTTPException(503, "The sign-in provider could not be reached. Please try again.") from exc


def _account_id(open_id: str, project: str) -> str:
    return hashlib.sha256(f"{project}:{open_id}".encode()).hexdigest()


def _create_verified_account(session: Session, owner: str, name: str) -> Account:
    """After provider verification, tolerate another request creating this same account."""
    account = Account(id=owner, name=name)
    session.add(account)
    try:
        session.commit()
    except IntegrityError:
        session.rollback()
        existing = session.get(Account, owner)
        if existing is None:
            raise  # Not a same-account creation race: preserve the actual failure.
        return existing
    return account


def current_principal(request: Request) -> Principal:
    token = request.cookies.get(COOKIE)
    if not token:
        raise HTTPException(401, "Sign in to access your private workspace.")
    oauth_enabled = _is_oauth_configured()
    if oauth_enabled:
        project, _, api, secret = _settings()
    else:
        project, secret = _local_settings()
        api = ""
    try:
        claims = jwt.decode(token, secret, algorithms=["HS256"], options={"require": ["exp", "appId", "openId"], "verify_aud": False})
        if claims["appId"] != project or not isinstance(claims["openId"], str) or not claims["openId"]:
            raise jwt.InvalidTokenError("Wrong project or identity")
    except jwt.PyJWTError as exc:
        raise HTTPException(401, "Your session expired. Please sign in again.") from exc
    owner = _account_id(claims["openId"], project)
    with request.app.state.session_factory() as session:
        account = session.get(Account, owner)
        if account is None:
            if not oauth_enabled:
                raise HTTPException(401, "Sign in to access your private workspace.")
            # Gateway/Preview sessions skip our callback: resolve identity here as well.
            info = _rpc(api, "GetUserInfoWithJwt", {"jwtToken": token, "projectId": project})
            if info.get("openId") != claims["openId"]:
                raise HTTPException(401, "Could not verify the signed-in identity.")
            account = _create_verified_account(session, owner, str(info.get("name") or "Your account")[:160])
        return Principal(owner, account.name)


@router.get("/me")
def me(request: Request):
    try:
        user = current_principal(request)
    except HTTPException as exc:
        if exc.status_code != 401:
            raise
        return {"user": None, "durable_storage": request.app.state.engine.dialect.name != "sqlite"}
    return {"user": {"id": user.id, "name": user.name}, "durable_storage": request.app.state.engine.dialect.name != "sqlite"}


@router.get("/login")
def login(request: Request, origin: str):
    oauth_enabled = _is_oauth_configured()
    parsed = urlsplit(origin)
    allowed_schemes = ("https",) if oauth_enabled else ("http", "https")
    # The browser supplies its actual public origin; never use the internal Host for redirects.
    if parsed.scheme not in allowed_schemes or not parsed.hostname or parsed.username or parsed.password or parsed.path not in ("", "/") or parsed.query or parsed.fragment:
        raise HTTPException(422, "Sign-in requires a valid application origin.")
    browser_origin = request.headers.get("origin")
    referer = request.headers.get("referer")
    ref_origin = None
    if referer:
        ref = urlsplit(referer)
        ref_origin = f"{ref.scheme}://{ref.netloc}"
    if origin.rstrip("/") not in (browser_origin, ref_origin):
        raise HTTPException(400, "Start sign-in from the application page.")
    from fastapi.responses import JSONResponse
    if not oauth_enabled:
        return JSONResponse({"url": origin.rstrip("/") + "/api/auth/local-login"})
    project, portal, _, secret = _settings()
    redirect_uri = origin.rstrip("/") + "/api/auth/callback"
    nonce = secrets.token_urlsafe(32)
    state = base64.b64encode(json.dumps({"redirectUri": redirect_uri, "nonce": nonce}).encode()).decode()
    nonce_cookie = jwt.encode({"nonce": nonce, "redirectUri": redirect_uri, "exp": int(time.time()) + 600, "purpose": "oauth-state"}, secret, algorithm="HS256")
    with request.app.state.session_factory() as session:
        session.add(OAuthNonce(id=hashlib.sha256(nonce.encode()).hexdigest(), expires_at=datetime.now(timezone.utc).replace(tzinfo=None) + timedelta(minutes=10)))
        session.commit()
    response = JSONResponse({"url": portal.rstrip("/") + "/app-auth?" + urlencode({"appId": project, "redirectUri": redirect_uri, "state": state, "responseType": "code"})})
    response.set_cookie(NONCE_COOKIE, nonce_cookie, max_age=600, httponly=True, secure=True, samesite="none", path="/api/auth")
    return response


@router.get("/local-login")
def local_login(request: Request):
    """Sign in with a local account when Manus OAuth credentials are not configured."""
    if _is_oauth_configured():
        raise HTTPException(404, "Not found")
    project, secret = _local_settings()
    open_id = "local-user"
    owner = _account_id(open_id, project)
    with request.app.state.session_factory() as session:
        account = session.get(Account, owner)
        if account is None:
            account = _create_verified_account(session, owner, "Local User")
    lifetime = 7 * 24 * 3600
    token = jwt.encode({"openId": open_id, "appId": project, "name": account.name, "exp": int(time.time()) + lifetime}, secret, algorithm="HS256")
    is_https = request.url.scheme == "https"
    response = RedirectResponse("/overview", status_code=303)
    response.set_cookie(
        COOKIE,
        token,
        max_age=lifetime,
        httponly=True,
        secure=is_https,
        samesite="none" if is_https else "lax",
        path="/",
    )
    return response


@router.get("/callback")
def callback(request: Request, code: str, state: str):
    project, _, api, secret = _settings()
    try:
        state_data = json.loads(base64.b64decode(state, validate=True))
        bound = jwt.decode(request.cookies.get(NONCE_COOKIE, ""), secret, algorithms=["HS256"], options={"require": ["exp"]})
        if bound.get("purpose") != "oauth-state" or not hmac.compare_digest(str(state_data.get("nonce", "")), str(bound.get("nonce", ""))) or state_data.get("redirectUri") != bound.get("redirectUri"):
            raise ValueError("State mismatch")
    except (ValueError, TypeError, jwt.PyJWTError) as exc:
        raise HTTPException(400, "Sign-in state expired or did not match. Start again from the app.") from exc
    with request.app.state.session_factory() as session:
        consumed = session.execute(update(OAuthNonce).where(OAuthNonce.id == hashlib.sha256(bound["nonce"].encode()).hexdigest(), OAuthNonce.used.is_(False), OAuthNonce.expires_at >= datetime.now(timezone.utc).replace(tzinfo=None)).values(used=True))
        if consumed.rowcount != 1:
            raise HTTPException(400, "This sign-in request was already used or expired. Start again.")
        session.commit()
    tokens = _rpc(api, "ExchangeToken", {"clientId": project, "grantType": "authorization_code", "code": code, "redirectUri": bound["redirectUri"]})
    if not tokens.get("accessToken"):
        raise HTTPException(401, "Sign-in did not return a valid token.")
    info = _rpc(api, "GetUserInfo", {"accessToken": tokens["accessToken"]})
    open_id = info.get("openId")
    if not isinstance(open_id, str) or not open_id:
        raise HTTPException(401, "Sign-in did not return an account identity.")
    owner = _account_id(open_id, project)
    with request.app.state.session_factory() as session:
        account = session.get(Account, owner)
        if account is None:
            account = _create_verified_account(session, owner, str(info.get("name") or "Your account")[:160])
    lifetime = 7 * 24 * 3600
    token = jwt.encode({"openId": open_id, "appId": project, "name": account.name, "exp": int(time.time()) + lifetime}, secret, algorithm="HS256")
    response = RedirectResponse("/overview", status_code=303)
    response.set_cookie(COOKIE, token, max_age=lifetime, httponly=True, secure=True, samesite="none", path="/")
    response.delete_cookie(NONCE_COOKIE, path="/api/auth", secure=True, samesite="none")
    return response


@router.post("/logout")
def logout(request: Request):
    from fastapi.responses import JSONResponse
    is_https = request.url.scheme == "https"
    samesite = "none" if is_https else "lax"
    response = JSONResponse({"ok": True})
    response.delete_cookie(COOKIE, path="/", secure=is_https, samesite=samesite)
    response.delete_cookie(NONCE_COOKIE, path="/api/auth", secure=is_https, samesite=samesite)
    return response
