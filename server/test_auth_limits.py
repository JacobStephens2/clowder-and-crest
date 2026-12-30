"""Regression tests for auth request size limits (issue #23).

Seams under test (public interfaces only):
  - The HTTP boundary of the assembled FastAPI app: an oversized body on an
    /api/auth/* route is rejected with 413 before JSON/Pydantic parsing,
    whether it arrives with a Content-Length header or in chunks, while
    non-auth routes and within-limit auth bodies pass through untouched.
  - The Pydantic request models: each capped field accepts its exact cap
    and rejects cap + 1 characters.
  - The schema bootstrap: init_db() emits length checks on
    auth_sessions.device_id / platform matching the model caps, including
    an idempotent ADD CONSTRAINT for databases created before the checks.

Caps are asserted as literals: password 128, deviceId 128, platform 32,
token 128, whole auth body 8192 bytes. Real clients send a 36-char UUID
device id, platform "web"/"native", and 43-char tokens
(secrets.token_urlsafe(32)), so every cap has generous headroom.

No database or SMTP server is needed: `db` and `mailer` are stubbed before
the app modules import them, and requests are driven over raw ASGI (the
server venv has no httpx, so fastapi.testclient is unavailable).

Run with the server venv:
    cd server && python -m unittest test_auth_limits -v
"""
import asyncio
import importlib.util
import json
import os
import sys
import types
import unittest
from contextlib import contextmanager

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
os.environ.setdefault("CLOWDER_SYNC_DB", "postgresql://unused/unused")

# --- stub db + mailer before auth/app import them ---------------------------


@contextmanager
def _db_cursor(commit=False, dict_rows=False):
    raise RuntimeError("test db stub: handler reached the database")
    yield  # pragma: no cover


_db_stub = types.ModuleType("db")
_db_stub.db_cursor = _db_cursor
_db_stub.init_db = lambda: None
sys.modules["db"] = _db_stub

_mailer_stub = types.ModuleType("mailer")
_mailer_stub.send_verification_email = lambda to, token: None
_mailer_stub.send_password_reset_email = lambda to, token: None
sys.modules["mailer"] = _mailer_stub

from pydantic import ValidationError  # noqa: E402

import auth  # noqa: E402
import clowder_sync_app  # noqa: E402

APP = clowder_sync_app.app

MAX_BODY = 8192


# --- raw ASGI driver ---------------------------------------------------------


def request(method, path, body=b"", headers=(), chunked=False):
    """Drive one HTTP request through the app. Returns (status, body)."""
    if chunked:
        chunks = [body[i : i + 1024] for i in range(0, len(body), 1024)] or [b""]
        messages = [
            {"type": "http.request", "body": c, "more_body": i < len(chunks) - 1}
            for i, c in enumerate(chunks)
        ]
    else:
        messages = [{"type": "http.request", "body": body, "more_body": False}]

    async def receive():
        if messages:
            return messages.pop(0)
        return {"type": "http.disconnect"}

    sent = []

    async def send(message):
        sent.append(message)

    scope = {
        "type": "http",
        "asgi": {"version": "3.0"},
        "http_version": "1.1",
        "method": method,
        "scheme": "https",
        "path": path,
        "raw_path": path.encode(),
        "query_string": b"",
        "headers": [
            (k.lower().encode(), v.encode()) for k, v in headers
        ],
        "client": ("testclient", 50000),
        "server": ("testserver", 443),
    }
    try:
        asyncio.run(APP(scope, receive, send))
    except Exception:
        # Starlette's ServerErrorMiddleware sends a 500 and re-raises; an
        # already-sent response is the observable outcome, so keep it.
        if not sent:
            raise
    status = next(m["status"] for m in sent if m["type"] == "http.response.start")
    resp_body = b"".join(
        m.get("body", b"") for m in sent if m["type"] == "http.response.body"
    )
    return status, resp_body


def json_headers(body, chunked=False):
    headers = [("content-type", "application/json")]
    if chunked:
        headers.append(("transfer-encoding", "chunked"))
    else:
        headers.append(("content-length", str(len(body))))
    return headers


# --- field caps --------------------------------------------------------------


class FieldLimitTests(unittest.TestCase):
    def assert_cap(self, model, kwargs, field, cap):
        ok = dict(kwargs, **{field: "x" * cap})
        model(**ok)  # at the cap: accepted
        over = dict(kwargs, **{field: "x" * (cap + 1)})
        with self.assertRaises(ValidationError, msg=f"{model.__name__}.{field}"):
            model(**over)

    def test_register_body_caps(self):
        base = {"email": "player@example.com", "password": "hunter2-hunter2"}
        self.assert_cap(auth.RegisterBody, base, "password", 128)
        self.assert_cap(auth.RegisterBody, base, "deviceId", 128)
        self.assert_cap(auth.RegisterBody, base, "platform", 32)

    def test_login_body_caps(self):
        base = {"email": "player@example.com", "password": "hunter2-hunter2"}
        self.assert_cap(auth.LoginBody, base, "password", 128)
        self.assert_cap(auth.LoginBody, base, "deviceId", 128)
        self.assert_cap(auth.LoginBody, base, "platform", 32)

    def test_verify_and_reset_caps(self):
        self.assert_cap(auth.VerifyBody, {}, "token", 128)
        self.assert_cap(auth.ResetBody, {"password": "hunter2-hunter2"}, "token", 128)
        self.assert_cap(auth.ResetBody, {"token": "t" * 43}, "password", 128)

    def test_real_client_values_fit(self):
        # The shipped client: UUID device id, "web"/"native", 43-char token.
        auth.RegisterBody(
            email="player@example.com",
            password="correct horse battery staple",
            deviceId="123e4567-e89b-12d3-a456-426614174000",
            platform="native",
        )
        auth.VerifyBody(token="t" * 43)


# --- pre-parse body size limit ----------------------------------------------


class BodySizeLimitTests(unittest.TestCase):
    def oversized_register_body(self):
        body = json.dumps(
            {
                "email": "player@example.com",
                "password": "x" * (MAX_BODY + 1000),
                "deviceId": "dev-1",
                "platform": "web",
            }
        ).encode()
        assert len(body) > MAX_BODY
        return body

    def test_oversized_auth_body_with_content_length_is_413(self):
        body = self.oversized_register_body()
        status, resp = request(
            "POST", "/api/auth/register", body, json_headers(body)
        )
        self.assertEqual(status, 413)
        self.assertIn(b"Request body too large", resp)

    def test_oversized_chunked_auth_body_is_413(self):
        body = self.oversized_register_body()
        status, resp = request(
            "POST",
            "/api/auth/register",
            body,
            json_headers(body, chunked=True),
            chunked=True,
        )
        self.assertEqual(status, 413)
        self.assertIn(b"Request body too large", resp)

    def test_body_exactly_at_limit_is_not_rejected_for_size(self):
        # Pad a verify-email token so the JSON body is exactly MAX_BODY
        # bytes. The token then breaks the 128-char field cap, so a 422
        # (not 413) proves the body reached the parser.
        template = json.dumps({"token": ""}).encode()
        body = json.dumps({"token": "t" * (MAX_BODY - len(template))}).encode()
        self.assertEqual(len(body), MAX_BODY)
        status, _ = request(
            "POST", "/api/auth/verify-email", body, json_headers(body)
        )
        self.assertEqual(status, 422)

    def test_small_auth_body_reaches_validation(self):
        body = json.dumps(
            {"email": "player@example.com", "password": "x" * 129}
        ).encode()
        status, _ = request(
            "POST", "/api/auth/register", body, json_headers(body)
        )
        self.assertEqual(status, 422)

    def test_oversized_body_on_non_auth_route_is_not_413(self):
        body = b"x" * (MAX_BODY + 1000)
        status, _ = request("POST", "/api/health", body, json_headers(body))
        self.assertEqual(status, 405)  # health is GET-only; no auth cap here

    def test_get_auth_route_passes_through(self):
        status, _ = request("GET", "/api/auth/me")
        self.assertEqual(status, 401)  # no session; not a size rejection


# --- database length checks --------------------------------------------------


class _FakeCursor:
    def __init__(self, executed):
        self._executed = executed

    def execute(self, sql, params=None):
        self._executed.append(sql)

    def close(self):
        pass


class _FakeConn:
    def __init__(self, executed):
        self._executed = executed

    def cursor(self, cursor_factory=None):
        return _FakeCursor(self._executed)

    def commit(self):
        pass

    def rollback(self):
        pass


class _FakePool:
    def __init__(self, executed):
        self._executed = executed

    def getconn(self):
        return _FakeConn(self._executed)

    def putconn(self, conn):
        pass


def load_real_db_module(executed):
    """Load db.py with psycopg2 stubbed so init_db()'s SQL is captured."""
    psycopg2 = types.ModuleType("psycopg2")
    extras = types.ModuleType("psycopg2.extras")
    extras.RealDictCursor = object
    pool = types.ModuleType("psycopg2.pool")
    pool.SimpleConnectionPool = lambda *a, **k: _FakePool(executed)
    psycopg2.extras = extras
    psycopg2.pool = pool
    saved = {name: sys.modules.get(name) for name in ("psycopg2", "psycopg2.extras", "psycopg2.pool")}
    sys.modules.update(
        {"psycopg2": psycopg2, "psycopg2.extras": extras, "psycopg2.pool": pool}
    )
    try:
        spec = importlib.util.spec_from_file_location(
            "db_real_under_test",
            os.path.join(os.path.dirname(os.path.abspath(__file__)), "db.py"),
        )
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        return module
    finally:
        for name, previous in saved.items():
            if previous is None:
                sys.modules.pop(name, None)
            else:
                sys.modules[name] = previous


class DbLengthCheckTests(unittest.TestCase):
    def test_init_db_emits_matching_length_checks(self):
        executed = []
        module = load_real_db_module(executed)
        module.init_db()
        sql = " ".join(" ".join(executed).split())
        self.assertIn("char_length(device_id) <= 128", sql)
        self.assertIn("char_length(platform) <= 32", sql)
        # Existing databases (table already created) gain the checks too.
        self.assertIn("ADD CONSTRAINT auth_sessions_device_id_len", sql)
        self.assertIn("ADD CONSTRAINT auth_sessions_platform_len", sql)


if __name__ == "__main__":
    unittest.main()
