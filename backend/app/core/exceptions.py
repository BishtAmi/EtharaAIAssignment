
class AppError(Exception):
    """Base class for all application-level errors."""
    status_code: int = 400

    def __init__(self, message: str):
        self.message = message
        super().__init__(message)


class NotFoundError(AppError):
    status_code = 404


class ConflictError(AppError):
    """Raised for uniqueness violations (duplicate SKU/email) etc."""
    status_code = 409


class InsufficientStockError(AppError):
    """Raised when an order requests more stock than is available."""
    status_code = 409


class ValidationAppError(AppError):
    """Raised for business-rule validation failures not caught by Pydantic."""
    status_code = 422
