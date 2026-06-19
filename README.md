# Inventory & Order Management System — Full Guide

A full-stack Inventory & Order Management System: React frontend, FastAPI backend, PostgreSQL database, all containerized with Docker Compose.

---

## 1. Stack

| Layer | Technology |
|---|---|
| Frontend | React 18 + Vite, React Router, plain CSS (no UI framework) |
| Backend | FastAPI (async), Pydantic v2, SQLAlchemy 2.0 (async) + asyncpg, Alembic |
| Database | PostgreSQL 16 |
| Orchestration | Docker Compose, nginx (serves the built frontend) |

---

## 2. Project structure

```
inventory-system/
├── .env.example              # copy to .env — root-level compose variables
├── .gitignore
├── docker-compose.yml
├── backend/
│   ├── app/
│   │   ├── main.py            # FastAPI app, CORS, exception handlers
│   │   ├── core/
│   │   │   ├── config.py       # env-driven settings
│   │   │   └── exceptions.py   # AppError hierarchy (NotFound/Conflict/InsufficientStock)
│   │   ├── db/
│   │   │   └── session.py      # async engine + session dependency
│   │   ├── models/              # SQLAlchemy ORM models (Product, Customer, Order, OrderItem)
│   │   ├── schemas/              # Pydantic request/response schemas
│   │   └── routers/              # /products, /customers, /orders endpoints
│   ├── alembic/                 # DB migrations
│   ├── requirements.txt
│   ├── Dockerfile
│   ├── .dockerignore
│   └── .env.example
└── frontend/
    ├── src/
    │   ├── api/                  # fetch wrappers per resource (products.js, customers.js, orders.js)
    │   ├── components/            # Modal, ConfirmDialog, FormField, StockBar, StatusBadge, etc.
    │   ├── context/ToastContext.jsx
    │   ├── pages/                 # DashboardPage, ProductsPage, CustomersPage, OrdersPage
    │   ├── App.jsx
    │   └── styles.css
    ├── index.html
    ├── package.json
    ├── vite.config.js
    ├── Dockerfile                 # multi-stage: Node build → nginx serve
    ├── nginx.conf                 # SPA fallback routing
    ├── .dockerignore
    └── .env.example
```

---

## 3. First-time setup

```bash
# 1. Unzip / clone the project, then from the project root:
cp .env.example .env

# 2. Open .env and set a real password
#    POSTGRES_PASSWORD=change_me_to_a_strong_password   <-- change this line
```

**This step is mandatory.** Docker Compose only reads variables from a file literally named `.env` in the same folder as `docker-compose.yml`. If you skip this, Postgres will fail to start with:
```
Error: Database is uninitialized and superuser password is not specified.
```

All variables live in one place — see `.env.example` for the full list (ports, CORS origins, the frontend's API base URL, etc). Nothing is hardcoded in `docker-compose.yml` itself; it's all `${VAR}` substitution.

---

## 4. Running it

```bash
docker compose up --build
```

This builds and starts three services:

| Service | What it does | Default port |
|---|---|---|
| `db` | PostgreSQL, with a named volume for persistence | `5432` |
| `backend` | Runs `alembic upgrade head`, then starts uvicorn | `8000` |
| `frontend` | Vite build served by nginx, with SPA routing fallback | `3000` |

Once it's up:
- **App** → http://localhost:3000
- **Swagger UI** → http://localhost:8000/docs
- **ReDoc** → http://localhost:8000/redoc
- **Health check** → http://localhost:8000/health

To stop everything:
```bash
docker compose down
```

To stop **and wipe the database** (useful if something got into a bad state):
```bash
docker compose down -v
```

### Important: rebuilding after changes

- **Backend code changes** → `docker compose up --build` (or `docker compose build backend`)
- **Frontend code changes** → same; Vite's build runs inside the image build step
- **Changed `VITE_API_BASE_URL`** → you must rebuild (`--build`), not just restart. Vite bakes this value into the static JS bundle at *build* time, not at container start. A restart alone won't pick up the new value.
- **If Docker seems to be running stale code** (e.g. an error references line numbers that don't match your actual files) → force a clean rebuild ignoring all cached layers:
  ```bash
  docker compose down -v
  docker compose build --no-cache
  docker compose up
  ```

---

## 5. Manually testing the API

```bash
# 1. Create a product
curl -X POST http://localhost:8000/products \
  -H "Content-Type: application/json" \
  -d '{"name": "Wireless Mouse", "sku": "WM-001", "price": 25.99, "quantity_in_stock": 50}'

# 2. Create a customer
curl -X POST http://localhost:8000/customers \
  -H "Content-Type: application/json" \
  -d '{"full_name": "Jane Doe", "email": "jane@example.com", "phone_number": "+1-555-0100"}'

# 3. Create an order (use the customer_id / product_id returned above)
curl -X POST http://localhost:8000/orders \
  -H "Content-Type: application/json" \
  -d '{"customer_id": 1, "items": [{"product_id": 1, "quantity": 3}]}'

# 4. Confirm stock was decremented
curl http://localhost:8000/products/1

# 5. Try to over-order — should return 409 Conflict
curl -X POST http://localhost:8000/orders \
  -H "Content-Type: application/json" \
  -d '{"customer_id": 1, "items": [{"product_id": 1, "quantity": 9999}]}'

# 6. Cancel an order (restores stock)
curl -X DELETE http://localhost:8000/orders/1
```

Or just use the Swagger UI at `/docs` — every endpoint is documented and testable there.

---

## 6. API reference

### Products
| Method | Path | Description |
|---|---|---|
| POST | `/products` | Create a product (SKU must be unique) |
| GET | `/products` | List all products |
| GET | `/products/{id}` | Get one product |
| PUT | `/products/{id}` | Update a product (partial updates supported) |
| DELETE | `/products/{id}` | Delete a product (fails with 409 if referenced by orders) |

### Customers
| Method | Path | Description |
|---|---|---|
| POST | `/customers` | Create a customer (email must be unique) |
| GET | `/customers` | List all customers |
| GET | `/customers/{id}` | Get one customer |
| DELETE | `/customers/{id}` | Delete a customer (fails with 409 if they have orders) |

### Orders
| Method | Path | Description |
|---|---|---|
| POST | `/orders` | Create an order with one or more line items |
| GET | `/orders` | List all orders |
| GET | `/orders/{id}` | Get one order with its line items |
| DELETE | `/orders/{id}` | Cancel an order and restore reserved stock |

---

## 7. Business rules implemented

| Rule | Where it's enforced |
|---|---|
| SKU must be unique | DB unique constraint + explicit pre-check → `409 Conflict` |
| Customer email must be unique | DB unique constraint + explicit pre-check → `409 Conflict` |
| Quantity in stock never negative | DB `CHECK` constraint + Pydantic `ge=0` validation |
| Orders blocked if stock is insufficient | Row-locked check inside `create_order` → `409 Conflict` |
| Stock auto-reduced when an order is placed | Same transaction as the stock check, so it's atomic |
| Order total is calculated automatically | Server computes from the product's current price; the client cannot submit its own price or total |
| Proper error handling & status codes | Custom `AppError` hierarchy + a global exception handler (404 / 409 / 422) |
| Request validation | Pydantic schemas reject malformed or missing fields before business logic runs |

---

## 8. Design decisions worth knowing

- **Order "delete" is a soft-cancel, not a hard delete.** `DELETE /orders/{id}` sets `status = cancelled` and restores the stock that order had reserved, rather than removing the row outright — this keeps order/audit history intact. If a literal hard delete is required instead, that's a small change to `routers/orders.py`.
- **Concurrency safety.** Stock checks use `SELECT ... FOR UPDATE` to lock the relevant product rows for the duration of an order transaction. This prevents two simultaneous orders from both "succeeding" against the same last few units of stock.
- **Price snapshotting.** Each `OrderItem` stores the unit price at the time of purchase. If a product's price changes later, historical order totals stay accurate.
- **`extend_existing=True` on Order/OrderItem tables.** A defensive setting added after a real bug where stale Docker layer caching caused the model module to load twice in one process, crashing Alembic with "table already defined." This makes model loading idempotent regardless of caching behavior.

---

## 9. Frontend feature checklist

- **Dashboard** — total products, total customers, total orders, low-stock products, recent orders, revenue from active orders
- **Products** — add / view / edit / delete, search by name or SKU, inline stock-health indicator (the "stock bar")
- **Customers** — add / view / delete, search by name or email
- **Orders** — create multi-product orders with live estimated total, view order details, cancel orders, client-side stock warnings before submission (the backend's check is still authoritative)
- **Cross-cutting** — toast notifications for success/error, modal-based forms, confirm-before-delete dialogs, field-level validation errors mapped from the backend's 422 responses, responsive layout (sidebar collapses to a top bar under 768px)

---

## 10. Troubleshooting

**`Database is uninitialized and superuser password is not specified`**
→ You haven't created `.env` from `.env.example` in the project root, or `POSTGRES_PASSWORD` is empty. Create/fix it, then `docker compose down -v && docker compose up --build` (the `-v` is needed because Postgres already created a broken data directory on the failed attempt).

**`Table 'orders' is already defined for this MetaData instance`**
→ Usually stale Docker build cache running old code. Force a clean rebuild: `docker compose down -v && docker compose build --no-cache && docker compose up`.

**Frontend loads but API calls fail / CORS errors in the browser console**
→ Check `CORS_ORIGINS` in `.env` includes the exact origin the frontend is served from (scheme + host + port). Check `VITE_API_BASE_URL` matches where the backend is actually reachable from the browser, then rebuild the frontend image.

**Changed an env var but nothing changed**
→ For the backend, restarting is enough (`docker compose restart backend`). For the frontend, you must rebuild (`docker compose up --build frontend`) because Vite bakes env vars into the static bundle at build time.

---

## 11. What's not built yet

- Deployment configs for free hosting platforms (e.g. Render/Railway for backend + DB, Vercel/Netlify for frontend)
- Automated tests (unit/integration)
- Authentication / authorization (currently the API is open — fine for local/dev use, not for a public deployment)