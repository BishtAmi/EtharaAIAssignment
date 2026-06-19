FROM python:3.12-slim

WORKDIR /app

# System deps needed to build some Python packages (e.g. asyncpg) cleanly.
RUN apt-get update && apt-get install -y --no-install-recommends \
    gcc \
    libpq-dev \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

EXPOSE 8000

# Run migrations, then start the API. Using sh -c so both commands run in
# the container's entrypoint without needing a separate script file.
CMD ["sh", "-c", "alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port 8000"]
