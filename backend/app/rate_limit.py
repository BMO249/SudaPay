"""Simple rate limits (too many requests from one place in a short time).

The wrong-try counters in the users table protect ONE account.
These limits protect against one computer trying MANY accounts or codes:
  - per IP address: login, OTP, register, recipient lookup, SMS endpoints
  - per user: wrong Cash Reload voucher codes

The counters live in the server memory. This is enough for one server
(the free Render plan runs one). With several servers a shared store would
be needed, see docs/security-limitations.md.
"""
import threading
import time
from collections import deque

from fastapi import Depends, Request

from app.config import settings
from app.deps import get_current_user
from app.errors import AppError
from app.models import User


class SlidingWindow:
    """At most `max_hits` hits per key in the last `seconds` seconds."""

    def __init__(self, name: str, max_hits: int, seconds: int):
        self.name = name
        self.max_hits = max_hits
        self.seconds = seconds
        self._hits: dict[str, deque[float]] = {}
        self._lock = threading.Lock()  # endpoints run in several threads

    def _clean(self, key: str, now: float) -> deque[float]:
        q = self._hits.setdefault(key, deque())
        while q and q[0] <= now - self.seconds:
            q.popleft()
        return q

    def check(self, key: str) -> None:
        """Raise 429 if the key has used all its hits. Does not count a hit."""
        if not settings.RATE_LIMIT_ENABLED:
            return
        now = time.monotonic()
        with self._lock:
            q = self._clean(key, now)
            if len(q) >= self.max_hits:
                wait = int(q[0] + self.seconds - now) + 1
                raise AppError(
                    "RATE_LIMITED", "Too many tries. Please wait a moment and try again.",
                    429, {"retry_after": wait},
                )
            if len(self._hits) > 50_000:  # keep memory small: drop empty keys
                for k in [k for k, v in self._hits.items() if not v]:
                    del self._hits[k]

    def hit(self, key: str) -> None:
        if not settings.RATE_LIMIT_ENABLED:
            return
        with self._lock:
            self._clean(key, time.monotonic()).append(time.monotonic())

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()


def client_ip(request: Request) -> str:
    """The visitor's IP address.

    On Vercel and Render the app sits behind a proxy, so the real address is
    the first one in X-Forwarded-For. Locally there is no proxy."""
    if settings.ENV == "production":
        forwarded = request.headers.get("x-forwarded-for", "")
        if forwarded:
            return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


# name, hits, seconds. Normal users never reach these numbers.
LOGIN = SlidingWindow("login", 20, 60)
# Codes (SMS and email). Per IP it is higher than per phone (5 in 15 min), because people on the
# same Wi-Fi or the same mobile network often share ONE address. 10 in 10 min blocked groups of testers.
OTP = SlidingWindow("otp", 20, 900)
OTP_VERIFY = SlidingWindow("otp_verify", 30, 600)
REGISTER = SlidingWindow("register", 10, 600)
LOOKUP = SlidingWindow("lookup", 60, 60)
SMS_IN = SlidingWindow("sms_inbound", 30, 60)
SMS_INBOX = SlidingWindow("sms_inbox", 120, 60)  # the simulator page asks every 3 s
VOUCHER_WRONG = SlidingWindow("voucher_wrong", 10, 900)  # per user, wrong codes only
# contacts check (up to 200 numbers each time): per user and per IP, so numbers cannot be tested in bulk
CONTACT_MATCH = SlidingWindow("contact_match", 10, 3600)

ALL = (LOGIN, OTP, OTP_VERIFY, REGISTER, LOOKUP, SMS_IN, SMS_INBOX, VOUCHER_WRONG, CONTACT_MATCH)


def per_ip(window: SlidingWindow):
    """Dependency: count this request against the visitor's IP address."""

    def dep(request: Request) -> None:
        ip = client_ip(request)
        window.check(ip)
        window.hit(ip)

    return dep


def lookup_limit(request: Request, user: User = Depends(get_current_user)) -> None:
    """Recipient lookup: per IP and per user, so names cannot be collected in bulk."""
    for key in (client_ip(request), f"user:{user.user_id}"):
        LOOKUP.check(key)
        LOOKUP.hit(key)
