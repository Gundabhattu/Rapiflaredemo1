import asyncio
import json
import unittest

from asgi import app


async def request_app(path, method="GET", body=b"", headers=()):
    messages = []
    received = False

    async def receive():
        nonlocal received
        if received:
            return {"type": "http.disconnect"}
        received = True
        return {"type": "http.request", "body": body, "more_body": False}

    async def send(message):
        messages.append(message)

    raw_path = path.encode()
    scope = {
        "type": "http",
        "asgi": {"version": "3.0", "spec_version": "2.4"},
        "http_version": "1.1",
        "method": method,
        "scheme": "http",
        "path": path,
        "raw_path": raw_path,
        "query_string": b"",
        "root_path": "",
        "headers": list(headers),
        "client": ("127.0.0.1", 12345),
        "server": ("127.0.0.1", 80),
    }
    await app(scope, receive, send)
    response = next(message for message in messages if message["type"] == "http.response.start")
    content = b"".join(
        message.get("body", b"")
        for message in messages
        if message["type"] == "http.response.body"
    )
    return response["status"], content


class TestVercelApp(unittest.TestCase):
    def request(self, *args, **kwargs):
        return asyncio.run(request_app(*args, **kwargs))

    def test_home_serves_frontend(self):
        status, content = self.request("/")
        self.assertEqual(status, 200)
        self.assertIn(b"Rapidflare", content)

    def test_catalog_api_returns_expected_counts(self):
        status, content = self.request("/api/catalog")
        self.assertEqual(status, 200)
        self.assertEqual(json.loads(content)["stats"]["products"], 20)

    def test_question_api_returns_source_backed_answer(self):
        body = json.dumps({"question": "Which products are EOL?"}).encode()
        status, content = self.request(
            "/api/ask",
            "POST",
            body,
            [(b"content-type", b"application/json"), (b"content-length", str(len(body)).encode())],
        )
        result = json.loads(content)
        self.assertEqual(status, 200)
        self.assertEqual(
            {row["product"] for row in result["rows"]},
            {"Jetson TX2", "NRU-120S", "reComputer Industrial J2012"},
        )

    def test_invalid_question_returns_frontend_error_shape(self):
        status, content = self.request("/api/ask", "POST", b'{"question":[]}')
        self.assertEqual(status, 400)
        self.assertIn("error", json.loads(content))


if __name__ == "__main__":
    unittest.main()
