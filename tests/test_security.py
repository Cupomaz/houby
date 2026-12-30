"""Security regression tests for the houby Flask application.

Run with:
    SECRET_KEY=... python -m unittest discover -s tests -v
"""
import json
import os
import tempfile
import time
import unittest
from unittest import mock

_TMP = tempfile.mkdtemp(prefix="houby-tests-")
os.environ.setdefault("SECRET_KEY", "a" * 64)
os.environ.setdefault("DATABASE_URL", f"sqlite:///{os.path.join(_TMP, 'test.sqlite')}")
os.environ["SESSION_COOKIE_SECURE"] = "false"
os.environ["TRUSTED_PROXY_HOPS"] = "0"
os.environ["ADMIN_EMAILS"] = "admin@example.com"

import app as app_module  # noqa: E402
import extensions as ext  # noqa: E402
import models  # noqa: E402
import pipeline  # noqa: E402


class SecurityTestCase(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.app = app_module.app
        cls.app.config["TESTING"] = True
        cls.app.config["WTF_CSRF_ENABLED"] = True
        app_module._ensure_built = lambda: None

        def _boom():
            raise RuntimeError("secret internal path /tmp/leak.sqlite")

        cls.app.add_url_rule("/api/_test_boom", "_test_boom", _boom)
        with cls.app.app_context():
            ext.db.drop_all()
            ext.db.create_all()

    def setUp(self):
        ext.limiter.reset()
        with self.app.app_context():
            models.HarvestEntry.query.delete()
            models.Place.query.delete()
            models.User.query.delete()
            ext.db.session.commit()

    def _client(self):
        return self.app.test_client()

    def _csrf(self, client):
        res = client.get("/api/me")
        self.assertEqual(res.status_code, 200)
        return res.get_json()["csrf_token"]

    def _create_user(self, email, password="correct-horse-battery"):
        with self.app.app_context():
            user = models.User(email=email)
            user.set_password(password)
            ext.db.session.add(user)
            ext.db.session.commit()
            return user.id

    def _login(self, client, email, password="correct-horse-battery"):
        token = self._csrf(client)
        res = client.post(
            "/api/auth/login",
            json={"email": email, "password": password},
            headers={"X-CSRFToken": token},
        )
        return res

    # --- Security headers ---
    def test_security_headers_present_on_all_responses(self):
        client = self._client()
        for path in ("/", "/api/me", "/api/places"):
            res = client.get(path)
            self.assertEqual(res.headers.get("X-Frame-Options"), "DENY")
            self.assertEqual(res.headers.get("X-Content-Type-Options"), "nosniff")
            self.assertEqual(
                res.headers.get("Referrer-Policy"),
                "strict-origin-when-cross-origin",
            )
            self.assertIn(
                "max-age=31536000", res.headers.get("Strict-Transport-Security", "")
            )
            self.assertIn("default-src 'self'", res.headers.get("Content-Security-Policy", ""))

    # --- Auth middleware / ownership ---
    def test_unauthenticated_api_returns_json_401(self):
        client = self._client()
        res = client.get("/api/places")
        self.assertEqual(res.status_code, 401)
        self.assertTrue(res.is_json)
        self.assertIn("error", res.get_json())

    def test_ownership_is_enforced(self):
        self._create_user("owner@example.com")
        self._create_user("other@example.com")
        client = self._client()
        self.assertEqual(self._login(client, "owner@example.com").status_code, 200)
        token = self._csrf(client)
        res = client.post(
            "/api/places",
            json={"name": "Moje místo", "lat": 49.75, "lon": 15.45},
            headers={"X-CSRFToken": token},
        )
        self.assertEqual(res.status_code, 201)
        place_id = res.get_json()["place"]["id"]

        other = self._client()
        self.assertEqual(self._login(other, "other@example.com").status_code, 200)
        other_token = self._csrf(other)
        for method, url in (
            ("get", f"/api/places/{place_id}"),
            ("patch", f"/api/places/{place_id}"),
            ("delete", f"/api/places/{place_id}"),
            ("get", f"/api/places/{place_id}/harvest"),
            ("post", f"/api/places/{place_id}/harvest"),
        ):
            if method in ("patch", "post"):
                response = getattr(other, method)(
                    url,
                    json={"name": "x", "date": "2024-01-01", "rating": 3},
                    headers={"X-CSRFToken": other_token},
                )
            elif method == "delete":
                response = other.delete(
                    url, headers={"X-CSRFToken": other_token}
                )
            else:
                response = getattr(other, method)(url)
            self.assertIn(response.status_code, (403, 404), msg=f"{method} {url}")

    # --- CSRF ---
    def test_csrf_required_on_mutating_endpoints(self):
        self._create_user("csrf@example.com")
        client = self._client()
        self.assertEqual(self._login(client, "csrf@example.com").status_code, 200)
        res = client.post(
            "/api/places",
            json={"name": "Bez tokenu", "lat": 50.0, "lon": 15.0},
        )
        self.assertEqual(res.status_code, 400)
        self.assertIn("CSRF", res.get_json().get("error", ""))

    def test_rebuild_is_protected_and_admin_only(self):
        self._create_user("user@example.com")
        self._create_user("admin@example.com")

        anon = self._client()
        anon_token = self._csrf(anon)
        res = anon.post("/api/rebuild", headers={"X-CSRFToken": anon_token})
        self.assertEqual(res.status_code, 401)

        user = self._client()
        self.assertEqual(self._login(user, "user@example.com").status_code, 200)
        user_token = self._csrf(user)
        res = user.post("/api/rebuild", headers={"X-CSRFToken": user_token})
        self.assertEqual(res.status_code, 403)

        admin = self._client()
        self.assertEqual(self._login(admin, "admin@example.com").status_code, 200)
        admin_token = self._csrf(admin)
        original = app_module.build_mod.run_build
        app_module.build_mod.run_build = lambda: None
        try:
            res = admin.post("/api/rebuild", headers={"X-CSRFToken": admin_token})
            self.assertEqual(res.status_code, 200)
        finally:
            app_module.build_mod.run_build = original

    # --- Rate limiting / X-Forwarded-For ---
    def test_xff_cannot_bypass_login_rate_limit(self):
        client = self._client()
        token = self._csrf(client)
        for i in range(10):
            res = client.post(
                "/api/auth/login",
                json={"email": f"nobody{i}@example.com", "password": "wrong-password"},
                headers={
                    "X-CSRFToken": token,
                    "X-Forwarded-For": f"203.0.113.{i + 1}",
                },
            )
            self.assertEqual(res.status_code, 401)
        res = client.post(
            "/api/auth/login",
            json={"email": "nobody-final@example.com", "password": "wrong-password"},
            headers={
                "X-CSRFToken": token,
                "X-Forwarded-For": "203.0.113.250",
            },
        )
        self.assertEqual(res.status_code, 429)

    def test_register_rate_limited(self):
        client = self._client()
        token = self._csrf(client)
        for i in range(3):
            res = client.post(
                "/api/auth/register",
                json={"email": f"new{i}@example.com", "password": "short"},
                headers={"X-CSRFToken": token},
            )
            self.assertEqual(res.status_code, 400)
        res = client.post(
            "/api/auth/register",
            json={"email": "new4@example.com", "password": "short"},
            headers={"X-CSRFToken": token},
        )
        self.assertEqual(res.status_code, 429)

    # --- Error handling ---
    def test_malformed_payloads_do_not_500(self):
        self._create_user("err@example.com")
        client = self._client()
        self.assertEqual(self._login(client, "err@example.com").status_code, 200)
        token = self._csrf(client)
        for payload in ([], "text", 123):
            res = client.post(
                "/api/places",
                json=payload,
                headers={"X-CSRFToken": token},
            )
            self.assertEqual(res.status_code, 400)
        res = client.post(
            "/api/places",
            json={"name": 123, "lat": 50, "lon": 15},
            headers={"X-CSRFToken": token},
        )
        self.assertEqual(res.status_code, 400)

    def test_unhandled_error_is_generic_and_logged(self):
        self.app.config["PROPAGATE_EXCEPTIONS"] = False
        client = self._client()
        with self.assertLogs("app", level="ERROR"):
            res = client.get("/api/_test_boom")
        self.assertEqual(res.status_code, 500)
        self.assertEqual(res.get_json(), {"error": "Something went wrong"})
        self.assertNotIn("secret internal", res.get_data(as_text=True))

    # --- Password hashing ---
    def test_passwords_use_scrypt(self):
        with self.app.app_context():
            user = models.User(email="hash@example.com")
            user.set_password("correct-horse-battery")
            self.assertTrue(user.password_hash.startswith("scrypt:"))
            self.assertTrue(user.check_password("correct-horse-battery"))
            self.assertFalse(user.check_password("wrong-password"))

    # --- Probability data freshness ---
    def test_data_fresh_requires_matching_probability_source(self):
        with tempfile.TemporaryDirectory() as tmp:
            meta_path = os.path.join(tmp, "meta.json")
            with mock.patch.object(app_module, "DATA_DIR", tmp):
                with open(meta_path, "w") as f:
                    json.dump({"probabilitySource": app_module.PROBABILITY_SOURCE}, f)
                self.assertTrue(app_module._data_fresh())

                with open(meta_path, "w") as f:
                    json.dump({"probabilitySource": "other"}, f)
                self.assertFalse(app_module._data_fresh())

                with open(meta_path, "w") as f:
                    json.dump({"timeLabel": "legacy"}, f)
                self.assertFalse(app_module._data_fresh())

                with open(meta_path, "w") as f:
                    json.dump({"probabilitySource": app_module.PROBABILITY_SOURCE}, f)
                old = time.time() - app_module.STALE_SECONDS - 1
                os.utime(meta_path, (old, old))
                self.assertFalse(app_module._data_fresh())

    # --- Build status sanitization ---
    def test_build_error_status_is_generic(self):
        original = pipeline.fetch_mushroom

        def fail():
            raise RuntimeError("internal path /tmp/secret.png")

        pipeline.fetch_mushroom = fail
        try:
            pipeline.run_build()
        finally:
            pipeline.fetch_mushroom = original
        self.assertEqual(pipeline.BUILD_STATUS["status"], "error")
        self.assertEqual(pipeline.BUILD_STATUS["message"], "build failed")


if __name__ == "__main__":
    unittest.main()
