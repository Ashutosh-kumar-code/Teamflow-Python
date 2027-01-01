import logging

from fastapi import BackgroundTasks

from ..config import get_settings
from ..tasks import send_email

logger = logging.getLogger("teamflow.notifications")


def _enqueue(to: str, subject: str, body: str) -> None:
    try:
        send_email.delay(to, subject, body)
    except Exception:  # a broker outage must never break the user's request
        logger.exception("Could not queue email to %s", to)


def notify(background: BackgroundTasks, to: str, subject: str, body: str) -> None:
    """Queue an email after the response is sent. Call only after committing."""
    link = get_settings().frontend_url
    subject = " ".join(subject.split())  # no newlines in mail headers
    background.add_task(_enqueue, to, f"[TeamFlow] {subject}", f"{body}\n\n{link}")
