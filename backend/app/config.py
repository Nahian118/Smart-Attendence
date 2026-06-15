"""Application configuration via pydantic-settings (all thresholds are env-var tunable per PRD §6.3)."""
from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    ENVIRONMENT: str = "development"
    SECRET_KEY: str = "change-me-in-production"
    ACCESS_TOKEN_EXPIRE_HOURS: int = 8

    DATABASE_URL: str = "postgresql+asyncpg://attendance:attendance@localhost:5432/attendance_db"
    REDIS_URL: str = "redis://localhost:6379/0"
    KAFKA_BROKER: str = "localhost:9092"

    ALLOWED_ORIGINS: list[str] = ["http://localhost:3000", "http://localhost"]

    # ── Recognition thresholds (PRD §6.3 — all tunable per deployment) ──
    CONFIDENCE_THRESHOLD: float = 0.50   # below → unknown (raise to 0.82 for production)
    LIVENESS_THRESHOLD: float = 0.80     # PRD §6.3: 0.80
    COOLDOWN_MINUTES: int = 5            # per person per camera

    # ── Alert thresholds ──────────────────────────────────────────────────
    AFTER_HOURS_BUFFER_MIN: int = 30     # minutes outside shift before after-hours alert fires
    LOITERING_THRESHOLD_MIN: int = 10    # minutes near one camera before loitering alert

    # ── Notifications ─────────────────────────────────────────────────────
    SLACK_WEBHOOK_URL: str = ""          # VIP / blacklist Slack channel
    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""
    ALERT_EMAIL_TO: str = ""

    # ── Storage / privacy ─────────────────────────────────────────────────
    SNAPSHOT_DIR: str = "/app/snapshots"
    FACE_ENCRYPTION_KEY: str = "ZmFrZS1mZXJuZXQta2V5LXJlcGxhY2UtaW4tcHJvZHVjdGlvbg=="
    EVENT_RETENTION_DAYS: int = 90       # face thumbnail + raw events purged after 90 days


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
