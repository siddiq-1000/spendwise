from __future__ import annotations

import ssl
from urllib.parse import quote

import pytest

import app.database as database


def test_managed_mysql_tls_keeps_certificate_and_hostname_verification(monkeypatch):
    captured = {}
    sentinel = object()

    def capture(url, **options):
        captured.update(url=url, options=options)
        return sentinel

    monkeypatch.setattr(database, "create_engine", capture)
    url = "mysql+pymysql://test:test@localhost/test?ssl=" + quote('{"rejectUnauthorized":true}')
    assert database.make_engine(url) is sentinel
    assert "ssl" not in captured["url"].query
    options = captured["options"]
    tls = options["connect_args"]["ssl"]
    assert isinstance(tls, ssl.SSLContext)
    assert tls.verify_mode == ssl.CERT_REQUIRED
    assert tls.check_hostname is True
    assert options["pool_pre_ping"] is True
    assert options["pool_recycle"] == 240
    assert options["pool_timeout"] == 15


@pytest.mark.parametrize("tls", ['{"rejectUnauthorized":false}', '[]', 'not-json'])
def test_managed_mysql_tls_fails_closed_on_unsafe_or_invalid_options(monkeypatch, tls):
    def must_not_connect(*args, **kwargs):
        pytest.fail("Unsafe TLS must fail before creating an engine")

    monkeypatch.setattr(database, "create_engine", must_not_connect)
    url = "mysql+pymysql://test:test@localhost/test?ssl=" + quote(tls)
    with pytest.raises(ValueError, match="TLS"):
        database.make_engine(url)
