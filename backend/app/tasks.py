import logging
import smtplib
from email.message import EmailMessage

from .celery_app import celery
from .config import get_settings

logger = logging.getLogger("teamflow.mail")


@celery.task(
    name="send_email",
    autoretry_for=(OSError, smtplib.SMTPException),
    retry_backoff=True,
    max_retries=3,
)
def send_email(to: str, subject: str, body: str) -> None:
    s = get_settings()
    if not s.smtp_host:
        logger.info("EMAIL (not sent, SMTP_HOST empty) to=%s subject=%s\n%s", to, subject, body)
        return

    message = EmailMessage()
    message["From"] = s.mail_from
    message["To"] = to
    message["Subject"] = subject
    message.set_content(body)

    with smtplib.SMTP(s.smtp_host, s.smtp_port, timeout=15) as smtp:
        if s.smtp_starttls:
            smtp.starttls()
        if s.smtp_user:
            smtp.login(s.smtp_user, s.smtp_password)
        smtp.send_message(message)
