from concurrent.futures import ThreadPoolExecutor
import threading
import time

import jwt
from fastapi.testclient import TestClient
from sqlalchemy import func, select

from app import auth
from app.main import create_app
from app.models import Account
from tests.test_auth import SECRET, configure


def test_simultaneous_first_gateway_requests_resolve_one_verified_account(tmp_path, monkeypatch):
    configure(monkeypatch)
    barrier = threading.Barrier(2)

    def identity(base, method, payload):
        assert method == "GetUserInfoWithJwt"
        barrier.wait(timeout=10)
        return {"openId": "concurrent-subject", "name": "Verified concurrent account"}

    monkeypatch.setattr(auth, "_rpc", identity)
    app = create_app(db_url=f"sqlite:///{tmp_path / 'race.sqlite'}")
    token = jwt.encode({"openId": "concurrent-subject", "appId": "test-project", "exp": int(time.time()) + 600}, SECRET, algorithm="HS256")
    with TestClient(app, base_url="https://spendwise.example") as client:
        client.cookies.set(auth.COOKIE, token)
        with ThreadPoolExecutor(max_workers=2) as pool:
            responses = list(pool.map(lambda _: client.get("/api/auth/me"), range(2)))
        assert all(response.status_code == 200 for response in responses)
        users = [response.json()["user"] for response in responses]
        assert users[0] == users[1]
        assert users[0]["name"] == "Verified concurrent account"
        with app.state.session_factory() as session:
            assert session.scalar(select(func.count()).select_from(Account)) == 1
            account = session.get(Account, users[0]["id"])
            assert account is not None and account.data_version == 0
