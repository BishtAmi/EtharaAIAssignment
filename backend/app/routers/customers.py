from fastapi import APIRouter, Depends, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import ConflictError, NotFoundError
from app.db.session import get_db
from app.models.customer import Customer
from app.schemas.customer import CustomerCreate, CustomerResponse

router = APIRouter(prefix="/customers", tags=["Customers"])


@router.post("", response_model=CustomerResponse, status_code=status.HTTP_201_CREATED)
async def create_customer(payload: CustomerCreate, db: AsyncSession = Depends(get_db)):
    """Create a new customer. Email must be unique."""
    existing = await db.scalar(select(Customer).where(Customer.email == payload.email))
    if existing:
        raise ConflictError(f"A customer with email '{payload.email}' already exists.")

    customer = Customer(**payload.model_dump())
    db.add(customer)
    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise ConflictError(f"A customer with email '{payload.email}' already exists.")
    await db.refresh(customer)
    return customer


@router.get("", response_model=list[CustomerResponse])
async def list_customers(db: AsyncSession = Depends(get_db)):
    """Retrieve all customers."""
    result = await db.scalars(select(Customer).order_by(Customer.id))
    return result.all()


@router.get("/{customer_id}", response_model=CustomerResponse)
async def get_customer(customer_id: int, db: AsyncSession = Depends(get_db)):
    """Retrieve a single customer by ID."""
    customer = await db.get(Customer, customer_id)
    if not customer:
        raise NotFoundError(f"Customer with id {customer_id} not found.")
    return customer


@router.delete("/{customer_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_customer(customer_id: int, db: AsyncSession = Depends(get_db)):
    """Delete a customer. Fails if the customer has existing orders."""
    customer = await db.get(Customer, customer_id)
    if not customer:
        raise NotFoundError(f"Customer with id {customer_id} not found.")

    try:
        await db.delete(customer)
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise ConflictError(
            "Cannot delete this customer because they have existing orders."
        )
