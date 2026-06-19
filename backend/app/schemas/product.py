from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class ProductBase(BaseModel):
    name: str = Field(..., min_length=1, max_length=255)
    sku: str = Field(..., min_length=1, max_length=100)
    price: float = Field(..., ge=0, description="Unit price, must be >= 0")
    quantity_in_stock: int = Field(..., ge=0, description="Stock quantity, must be >= 0")


class ProductCreate(ProductBase):
    pass


class ProductUpdate(BaseModel):
    """All fields optional, so PUT can be used for partial or full updates."""
    name: str | None = Field(None, min_length=1, max_length=255)
    sku: str | None = Field(None, min_length=1, max_length=100)
    price: float | None = Field(None, ge=0)
    quantity_in_stock: int | None = Field(None, ge=0)


class ProductResponse(ProductBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    created_at: datetime
    updated_at: datetime
