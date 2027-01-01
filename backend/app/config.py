import os
from functools import lru_cache

from pydantic import field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

DEFAULT_SECRET = "dev-only-secret-do-not-use-in-production-0000"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    environment: str = "development"
    database_url: str = "sqlite:///./teamflow.db"

    jwt_secret: str = DEFAULT_SECRET
    access_token_minutes: int = 30
    refresh_token_days: int = 7

    redis_url: str = "redis://localhost:6379/0"
    celery_eager: bool = True

    cors_origins: str = "http://localhost:5173"
    frontend_url: str = "http://localhost:5173"

    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_starttls: bool = True
    mail_from: str = "no-reply@teamflow.local"

    @field_validator("database_url")
    @classmethod
    def use_psycopg(cls, url: str) -> str:
        """Hosts hand out postgres:// URLs; we ship the psycopg (v3) driver."""
        for prefix in ("postgresql://", "postgres://"):
            if url.startswith(prefix):
                return "postgresql+psycopg://" + url.removeprefix(prefix)
        return url

    @model_validator(mode="after")
    def check_secret(self):
        # VERCEL is set by Vercel itself, so a forgotten ENVIRONMENT can't weaken this.
        deployed = self.environment == "production" or bool(os.getenv("VERCEL"))
        if deployed and (
            self.jwt_secret == DEFAULT_SECRET or len(self.jwt_secret) < 32
        ):
            raise ValueError("Set JWT_SECRET to a random value of at least 32 characters")
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()
