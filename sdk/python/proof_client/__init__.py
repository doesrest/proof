from __future__ import annotations

import json
import time
from typing import Any
from urllib.error import HTTPError
from urllib.parse import quote, urlencode
from urllib.request import Request, urlopen

__all__ = ["Proof", "ProofError"]


class ProofError(Exception):
    def __init__(self, status: int, message: str, field: str | None = None):
        super().__init__(message)
        self.status = status
        self.field = field


class Proof:
    def __init__(self, key: str, url: str = "https://proof.does.rest", timeout: float = 60):
        self._key = key
        self._url = url.rstrip("/")
        self._timeout = timeout
        self.checks = _Checks(self)
        self.sources = _Sources(self)

    def request(self, method: str, path: str, *, query: dict[str, Any] | None = None, body: dict[str, Any] | None = None) -> Any:
        chosen = {name: value for name, value in (query or {}).items() if value is not None}
        given = {name: value for name, value in (body or {}).items() if value is not None}
        request = Request(
            f"{self._url}/v1{path}{'?' + urlencode(chosen) if chosen else ''}",
            method=method,
            data=json.dumps(given).encode() if body is not None else None,
            headers={"Authorization": f"Bearer {self._key}", "Content-Type": "application/json"},
        )
        try:
            with urlopen(request, timeout=self._timeout) as response:
                return json.load(response)
        except HTTPError as error:
            raise _to_error(error) from None


def _to_error(error: HTTPError) -> ProofError:
    try:
        details = json.load(error)["error"]
    except (ValueError, KeyError):
        details = {}
    message = details.get("message", f"The server answered with status {error.code}.")
    return ProofError(error.code, message, details.get("field"))


class _Part:
    def __init__(self, client: Proof):
        self._request = client.request


class _Checks(_Part):
    def start(self, text: str, *, agent: str | None = None, sources: list[str] | None = None, wait: int | None = None) -> dict[str, Any]:
        return self._request("POST", "/checks", body={"text": text, "agent": agent, "sources": sources, "wait": wait})

    def get(self, check: str, *, wait: int | None = None) -> dict[str, Any]:
        return self._request("GET", f"/checks/{quote(check, safe='')}", query={"wait": wait})

    def list(self, *, before: int | None = None, limit: int | None = None) -> list[dict[str, Any]]:
        return self._request("GET", "/checks", query={"before": before, "limit": limit})["checks"]

    def repeat(self, check: str) -> dict[str, Any]:
        return self._request("POST", f"/checks/{quote(check, safe='')}/repeat")

    def delete(self, check: str) -> bool:
        return self._request("DELETE", f"/checks/{quote(check, safe='')}")["deleted"]

    def run(self, text: str, *, agent: str | None = None, sources: list[str] | None = None, timeout: float = 600) -> dict[str, Any]:
        deadline = time.monotonic() + timeout
        check = self.start(text, agent=agent, sources=sources, wait=25)
        while check["status"] in ("waiting", "working") and time.monotonic() < deadline:
            check = self.get(check["id"], wait=25)
        return check


class _Sources(_Part):
    def add(self, *, name: str | None = None, url: str | None = None, text: str | None = None) -> dict[str, Any]:
        return self._request("POST", "/sources", body={"name": name, "url": url, "text": text})

    def list(self) -> list[dict[str, Any]]:
        return self._request("GET", "/sources")["sources"]

    def refresh(self, source: str) -> dict[str, Any]:
        return self._request("POST", f"/sources/{quote(source, safe='')}/refresh")

    def remove(self, source: str) -> bool:
        return self._request("DELETE", f"/sources/{quote(source, safe='')}")["removed"]
