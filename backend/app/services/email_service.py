"""Send emails (password reset, security notices) with Brevo (https://www.brevo.com).

Brevo's free plan sends 300 emails a day and works with a normal sender address
(no own domain needed). Settings (on Render, never in Git):
    BREVO_API_KEY   the API key from Brevo (SMTP & API -> API keys)
    EMAIL_FROM      the sender address you verified in Brevo, e.g. sudapay.support@gmail.com

If the key is missing (local development, tests) the email is not sent and the
function returns False. The API never tells the caller if an email exists.
"""
import json
import logging
import urllib.error
import urllib.request

from app.config import settings

log = logging.getLogger("sudapay.email")

BREVO_URL = "https://api.brevo.com/v3/smtp/email"

# Tests replace this with a list to read the emails that would be sent.
outbox: list[dict] | None = None


def send_email(to: str, subject: str, text: str, html: str) -> bool:
    message = {"to": to, "subject": subject, "text": text, "html": html}
    if outbox is not None:
        outbox.append(message)
        return True
    if not settings.BREVO_API_KEY or not settings.EMAIL_FROM:
        log.warning("Email not sent: BREVO_API_KEY or EMAIL_FROM is not set")
        return False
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
            return 200 <= res.status < 300
    except (urllib.error.URLError, TimeoutError) as e:
        # never log the address or the link, only that it failed
        log.error("Email sending failed: %s", type(e).__name__)
        return False
