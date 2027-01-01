from logging.config import fileConfig

from alembic import context

from app import models  # also registers the tables
from app.config import get_settings
from app.database import Base, make_engine

if context.config.config_file_name:
    fileConfig(context.config.config_file_name)


def render_item(kind, obj, autogen_context):
    # Keep migrations independent of app code.
    if kind == "type" and isinstance(obj, models.UTCDateTime):
        return "sa.DateTime(timezone=True)"
    return False


def run() -> None:
    url = get_settings().database_url
    if context.is_offline_mode():
        context.configure(url=url, target_metadata=Base.metadata, literal_binds=True)
        with context.begin_transaction():
            context.run_migrations()
        return
    with make_engine(url).connect() as connection:
        context.configure(connection=connection, target_metadata=Base.metadata, render_item=render_item)
        with context.begin_transaction():
            context.run_migrations()


run()
