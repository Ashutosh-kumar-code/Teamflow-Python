from celery import Celery

from .config import get_settings

settings = get_settings()

celery = Celery("teamflow", broker=settings.redis_url, include=["app.tasks"])
celery.conf.update(
    task_always_eager=settings.celery_eager,
    task_ignore_result=True,
    task_serializer="json",
    accept_content=["json"],
    # Fail fast if Redis is down instead of hanging the API.
    task_publish_retry=False,
    broker_transport_options={"socket_connect_timeout": 2},
    broker_connection_retry_on_startup=True,
)
