from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    # --- Database ---
    DATABASE_URL: str = (
        "postgresql+asyncpg://postgres:postgres@db:5432/inventory_db"
    )

    # --- App ---
    APP_NAME: str = "Inventory & Order Management API"
    ENVIRONMENT: str = "development"
    API_V1_PREFIX: str = ""

    # --- CORS ---
    # Comma-separated list of allowed origins, e.g. "http://localhost:3000,https://myapp.com"
    CORS_ORIGINS: str = "http://localhost:3000"

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    @property
    def cors_origins_list(self) -> list[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]


settings = Settings()
