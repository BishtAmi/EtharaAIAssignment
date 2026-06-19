from fastapi import APIRouter, Depends, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.exceptions import ConflictError, InsufficientStockError, NotFoundError
from app.db.session import get_db
from app.models.customer import Customer
from app.models.order import Order, OrderItem, OrderStatus
from app.models.product import Product
from app.schemas.order import OrderCreate, OrderResponse

router = APIRouter(prefix="/orders", tags=["Orders"])


async def _get_order_or_404(db: AsyncSession, order_id: int) -> Order:
    order = await db.scalar(
        select(Order)
        .where(Order.id == order_id)
        .options(selectinload(Order.items))
    )
    if not order:
        raise NotFoundError(f"Order with id {order_id} not found.")
    return order


@router.post("", response_model=OrderResponse, status_code=status.HTTP_201_CREATED)
async def create_order(payload: OrderCreate, db: AsyncSession = Depends(get_db)):
    """
    Create a new order.

    Steps:
      1. Verify the customer exists.
      2. Lock and load every referenced product, verifying it exists and
         has sufficient stock.
      3. Decrement stock, compute line totals using current product price,
         and sum them into the order total.
      4. Persist the order and its line items atomically.
    """
    customer = await db.get(Customer, payload.customer_id)
    if not customer:
        raise NotFoundError(f"Customer with id {payload.customer_id} not found.")

    # Merge duplicate product_ids in the request (e.g. same product listed
    # twice) so stock is checked against the combined requested quantity.
    requested_quantities: dict[int, int] = {}
    for item in payload.items:
        requested_quantities[item.product_id] = (
            requested_quantities.get(item.product_id, 0) + item.quantity
        )

    product_ids = list(requested_quantities.keys())

    # Lock the product rows for the duration of this transaction to prevent
    # concurrent orders from overselling the same stock.
    result = await db.execute(
        select(Product).where(Product.id.in_(product_ids)).with_for_update()
    )
    products_by_id = {p.id: p for p in result.scalars().all()}

    missing_ids = [pid for pid in product_ids if pid not in products_by_id]
    if missing_ids:
        raise NotFoundError(f"Product(s) not found: {missing_ids}")

    insufficient: list[str] = []
    for product_id, qty_requested in requested_quantities.items():
        product = products_by_id[product_id]
        if product.quantity_in_stock < qty_requested:
            insufficient.append(
                f"'{product.name}' (sku={product.sku}): requested {qty_requested}, "
                f"available {product.quantity_in_stock}"
            )
    if insufficient:
        raise InsufficientStockError(
            "Insufficient stock for: " + "; ".join(insufficient)
        )

    order = Order(customer_id=customer.id, status=OrderStatus.CONFIRMED, total_amount=0)
    total_amount = 0.0

    for product_id, qty_requested in requested_quantities.items():
        product = products_by_id[product_id]
        unit_price = float(product.price)

        product.quantity_in_stock -= qty_requested
        total_amount += unit_price * qty_requested

        order.items.append(
            OrderItem(
                product_id=product.id,
                quantity=qty_requested,
                unit_price=unit_price,
            )
        )

    order.total_amount = round(total_amount, 2)

    db.add(order)
    await db.commit()

    # Re-fetch with items eagerly loaded for a clean response.
    return await _get_order_or_404(db, order.id)


@router.get("", response_model=list[OrderResponse])
async def list_orders(db: AsyncSession = Depends(get_db)):
    """Retrieve all orders, including their line items."""
    result = await db.scalars(
        select(Order).options(selectinload(Order.items)).order_by(Order.id)
    )
    return result.all()


@router.get("/{order_id}", response_model=OrderResponse)
async def get_order(order_id: int, db: AsyncSession = Depends(get_db)):
    """Retrieve a single order by ID, including its line items."""
    return await _get_order_or_404(db, order_id)


@router.delete("/{order_id}", response_model=OrderResponse)
async def cancel_order(order_id: int, db: AsyncSession = Depends(get_db)):
    """
    Cancel an order.

    Rather than hard-deleting the order record (which would destroy
    financial/audit history), this marks the order CANCELLED and restores
    the stock that was reserved for it. Already-cancelled orders return a
    409 Conflict to avoid double-restoring stock.
    """
    order = await _get_order_or_404(db, order_id)

    if order.status == OrderStatus.CANCELLED:
        raise ConflictError(f"Order {order_id} is already cancelled.")

    # Restock each product, locking rows to stay consistent under concurrency.
    product_ids = [item.product_id for item in order.items]
    result = await db.execute(
        select(Product).where(Product.id.in_(product_ids)).with_for_update()
    )
    products_by_id = {p.id: p for p in result.scalars().all()}

    for item in order.items:
        product = products_by_id.get(item.product_id)
        if product:
            product.quantity_in_stock += item.quantity

    order.status = OrderStatus.CANCELLED
    await db.commit()
    return await _get_order_or_404(db, order.id)
