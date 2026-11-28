from __future__ import annotations

import base64
import json
import time
from urllib.parse import parse_qs, urlsplit

import jwt
from fastapi.testclient import TestClient

from app import auth
from app.main import create_app


SECRET = "test-only-signing-secret-not-used-outside-pytest"


def configure(monkeypatch):
    for name, value in {"MANUS_PROJECT_ID": "test-project", "MANUS_JWT_SECRET": SECRET, "MANUS_OAUTH_PORTAL_URL": "https://identity.example", "MANUS_OAUTH_API_URL": "https://api.identity.example"}.items():
        monkeypatch.setenv(name, value)


def test_jwt_validation_and_first_gateway_account_resolution(tmp_path, monkeypatch):
    configure(monkeypatch)
    calls = []

    def identity(base, method, payload):
        calls.append((method, payload))
        return {"openId": "real-provider-subject", "name": "Verified person"}

    monkeypatch.setattr(auth, "_rpc", identity)
    app = create_app(db_url=f"sqlite:///{tmp_path / 'jwt.sqlite'}")
    with TestClient(app, base_url="https://spendwise.example") as client:
        assert client.get("/api/auth/me").json()["user"] is None
        for claims in (
            {"openId": "real-provider-subject", "appId": "wrong-project", "exp": int(time.time()) + 600},
            {"openId": "real-provider-subject", "appId": "test-project", "exp": int(time.time()) - 1},
            {"openId": "real-provider-subject", "exp": int(time.time()) + 600},
        ):
            client.cookies.set(auth.COOKIE, jwt.encode(claims, SECRET, algorithm="HS256"))
            assert client.get("/api/sync").status_code == 401
        token = jwt.encode({"openId": "real-provider-subject", "appId": "test-project", "exp": int(time.time()) + 600}, SECRET, algorithm="HS256")
        client.cookies.set(auth.COOKIE, token)
        me = client.get("/api/auth/me")
        assert me.status_code == 200
        assert me.json()["user"]["name"] == "Verified person"
        assert calls == [("GetUserInfoWithJwt", {"jwtToken": token, "projectId": "test-project"})]
        assert client.get("/api/sync").json()["owner_id"] == me.json()["user"]["id"]
        assert len(calls) == 1
        assert me.headers["cache-control"] == "private, no-store"


def test_oauth_callback_binds_and_consumes_nonce(tmp_path, monkeypatch):
    configure(monkeypatch)
    calls = []

    def identity(base, method, payload):
        calls.append((method, payload))
        return {"accessToken": "test-access-token"} if method == "ExchangeToken" else {"openId": "oauth-subject", "name": "OAuth person"}

    monkeypatch.setattr(auth, "_rpc", identity)
    app = create_app(db_url=f"sqlite:///{tmp_path / 'oauth.sqlite'}")
    with TestClient(app, base_url="https://spendwise.example", follow_redirects=False) as client:
        origin = "https://spendwise.example"
        login = client.get("/api/auth/login", params={"origin": origin}, headers={"referer": origin + "/"})
        assert login.status_code == 200
        params = parse_qs(urlsplit(login.json()["url"]).query)
        assert params["redirectUri"] == [origin + "/api/auth/callback"]
        assert "Secure" in login.headers["set-cookie"] and "SameSite=none" in login.headers["set-cookie"]
        state = params["state"][0]
        nonce_cookie = client.cookies.get(auth.NONCE_COOKIE)
        assert nonce_cookie is not None
        tampered = json.loads(base64.b64decode(state))
        tampered["nonce"] = "different-browser"
        invalid = base64.b64encode(json.dumps(tampered).encode()).decode()
        assert client.get("/api/auth/callback", params={"state": invalid, "code": "code"}).status_code == 400
        callback = client.get("/api/auth/callback", params={"state": state, "code": "code"})
        assert callback.status_code == 303 and callback.headers["location"] == "/overview"
        assert auth.COOKIE in callback.headers["set-cookie"]
        assert calls[0][1] == {"clientId": "test-project", "grantType": "authorization_code", "code": "code", "redirectUri": origin + "/api/auth/callback"}
        assert client.get("/api/auth/me").json()["user"]["name"] == "OAuth person"
        client.cookies.set(auth.NONCE_COOKIE, nonce_cookie)
        assert client.get("/api/auth/callback", params={"state": state, "code": "code"}).status_code == 400
        assert len(calls) == 2
        assert client.post("/api/auth/logout", headers={"X-Spendwise-Request": "1"}).status_code == 200
        assert client.get("/api/auth/me").json()["user"] is None
