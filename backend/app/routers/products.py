from fastapi import APIRouter, Depends, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import ConflictError, NotFoundError
from app.db.session import get_db
from app.models.product import Product
from app.schemas.product import ProductCreate, ProductResponse, ProductUpdate

router = APIRouter(prefix="/products", tags=["Products"])


@router.post("", response_model=ProductResponse, status_code=status.HTTP_201_CREATED)
async def create_product(payload: ProductCreate, db: AsyncSession = Depends(get_db)):
    """Create a new product. SKU must be unique."""
    existing = await db.scalar(select(Product).where(Product.sku == payload.sku))
    if existing:
        raise ConflictError(f"A product with SKU '{payload.sku}' already exists.")

    product = Product(**payload.model_dump())
    db.add(product)
    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise ConflictError(f"A product with SKU '{payload.sku}' already exists.")
    await db.refresh(product)
    return product


@router.get("", response_model=list[ProductResponse])
async def list_products(db: AsyncSession = Depends(get_db)):
    """Retrieve all products."""
    result = await db.scalars(select(Product).order_by(Product.id))
    return result.all()


@router.get("/{product_id}", response_model=ProductResponse)
async def get_product(product_id: int, db: AsyncSession = Depends(get_db)):
    """Retrieve a single product by ID."""
    product = await db.get(Product, product_id)
    if not product:
        raise NotFoundError(f"Product with id {product_id} not found.")
    return product


@router.put("/{product_id}", response_model=ProductResponse)
async def update_product(
    product_id: int, payload: ProductUpdate, db: AsyncSession = Depends(get_db)
):
    """Update product details. Supports partial updates."""
    product = await db.get(Product, product_id)
    if not product:
        raise NotFoundError(f"Product with id {product_id} not found.")

    update_data = payload.model_dump(exclude_unset=True)

    # If SKU is changing, enforce uniqueness explicitly for a clean error message.
    new_sku = update_data.get("sku")
    if new_sku and new_sku != product.sku:
        existing = await db.scalar(select(Product).where(Product.sku == new_sku))
        if existing:
            raise ConflictError(f"A product with SKU '{new_sku}' already exists.")

    for field, value in update_data.items():
        setattr(product, field, value)

    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise ConflictError(f"A product with SKU '{new_sku}' already exists.")
    await db.refresh(product)
    return product


@router.delete("/{product_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_product(product_id: int, db: AsyncSession = Depends(get_db)):
    """Delete a product. Fails if the product is referenced by existing orders."""
    product = await db.get(Product, product_id)
    if not product:
        raise NotFoundError(f"Product with id {product_id} not found.")

    try:
        await db.delete(product)
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise ConflictError(
            "Cannot delete this product because it is referenced by existing orders."
        )
