"""Send emails (verification codes, security notices) with Brevo (https://www.brevo.com).

Brevo's free plan sends 300 emails a day through an HTTP API (no SMTP connection to
open, no Gmail limits). Settings (on Render, never in Git):
    BREVO_API_KEY   the API key from Brevo (SMTP & API -> API keys)
    EMAIL_FROM      the sender address you verified in Brevo, e.g. sudapay.support@gmail.com

How codes are sent:
- The code is saved and shown in SudaPay messages first, so nobody waits for an email.
- `queue_email` sends the email AFTER the HTTP answer (FastAPI BackgroundTasks).
- `send_email_with_retry` tries 3 times (waits 1 s, then 3 s) and logs every result.

If the key is missing (local development, tests) the email is not sent and the
functions return False. The logs never contain the address or the code.
"""
import json
import logging
import time
import urllib.error
import urllib.request

from fastapi import BackgroundTasks

from app.config import settings

log = logging.getLogger("sudapay.email")

BREVO_URL = "https://api.brevo.com/v3/smtp/email"
ATTEMPTS = 3
BACKOFF_SECONDS = (1, 3)  # wait before the 2nd and the 3rd try

# Tests replace this with a list to read the emails that would be sent.
outbox: list[dict] | None = None


def is_configured() -> bool:
    return outbox is not None or bool(settings.BREVO_API_KEY and settings.EMAIL_FROM)


def _send_once(to: str, subject: str, text: str, html: str) -> tuple[bool, bool, str]:
    """One try. Returns (sent, worth_retrying, what_happened)."""
    body = json.dumps({
        "sender": {"name": "SudaPay", "email": settings.EMAIL_FROM},
        "to": [{"email": to}],
        "subject": subject,
        "textContent": text,
        "htmlContent": html,
    }).encode("utf-8")
    req = urllib.request.Request(BREVO_URL, data=body, method="POST", headers={
        "api-key": settings.BREVO_API_KEY, "Content-Type": "application/json", "Accept": "application/json",
    })
    try:
        with urllib.request.urlopen(req, timeout=10) as res:
            return 200 <= res.status < 300, res.status >= 500, f"HTTP {res.status}"
    except urllib.error.HTTPError as e:
        # 4xx = Brevo refused the message (bad key, sender not verified, daily limit): retrying will not help,
        # except 429 (too many at once). The Brevo error code (not the address) is logged.
        try:
            detail = json.loads(e.read().decode("utf-8", "replace")).get("code", "")
        except Exception:  # noqa: BLE001
            detail = ""
        return False, e.code == 429 or e.code >= 500, f"HTTP {e.code} {detail}".strip()
    except (urllib.error.URLError, TimeoutError, OSError) as e:
        return False, True, type(e).__name__  # network problem: try again


def send_email(to: str, subject: str, text: str, html: str) -> bool:
    """Send one email now (one try). Returns True if Brevo accepted it."""
    if outbox is not None:
        outbox.append({"to": to, "subject": subject, "text": text, "html": html})
        return True
    if not is_configured():
        log.warning("Email not sent: BREVO_API_KEY or EMAIL_FROM is not set")
        return False
    sent, _, what = _send_once(to, subject, text, html)
    log.info("email %s: %s", "sent" if sent else "failed", what)
    return sent


def send_email_with_retry(to: str, subject: str, text: str, html: str, tag: str = "email") -> bool:
    """Up to 3 tries with a short wait. Every try is logged (without the address)."""
    if outbox is not None:
        return send_email(to, subject, text, html)
    if not is_configured():
        log.warning("%s not sent: BREVO_API_KEY or EMAIL_FROM is not set", tag)
        return False
    for attempt in range(1, ATTEMPTS + 1):
        sent, retry, what = _send_once(to, subject, text, html)
        if sent:
            log.info("%s sent (try %d/%d, %s)", tag, attempt, ATTEMPTS, what)
            return True
        log.warning("%s failed (try %d/%d, %s)", tag, attempt, ATTEMPTS, what)
        if not retry or attempt == ATTEMPTS:
            break
        time.sleep(BACKOFF_SECONDS[attempt - 1])
    log.error("%s NOT delivered after %d tries; the code is still in SudaPay messages", tag, attempt)
    return False


def queue_email(background: BackgroundTasks | None, to: str, subject: str, text: str, html: str,
                tag: str = "email") -> bool:
    """Send after the HTTP answer. Returns True if an email service is set up (the email is on its way)."""
    if background is None:
        return send_email_with_retry(to, subject, text, html, tag)
    if not is_configured():
        log.warning("%s not sent: BREVO_API_KEY or EMAIL_FROM is not set", tag)
        return False
    background.add_task(send_email_with_retry, to, subject, text, html, tag)
    return True
