
from __future__ import annotations

from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    gemini_api_key: str = ""
    llm_model: str = "gemini-3.8-flash"
    mongodb_uri: str = "mongodb://127.0.0.1:27017"
    mongodb_db: str = "tripchaos"
    demo_email: str = "demo@tripchaos.app"
    demo_password: str = "demo1234"
    llm_cache_dir: str = "./.llm_cache"
    nominatim_user_agent: str = "TripChaosAI/1.0 (contact@tripchaos.example)"
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    model_config = SettingsConfigDict(
        env_file="backend/.env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
