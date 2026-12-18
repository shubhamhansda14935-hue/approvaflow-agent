"""SQLAlchemy ORM models and Pydantic schemas for ApprovaFlow AI."""

import re
from datetime import date, datetime, timezone
from enum import Enum
from typing import Any, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator
from sqlalchemy import (
    JSON,
    Boolean,
    Date,
    DateTime,
    Enum as SQLEnum,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

try:
    from .database import Base
except ImportError:
    from database import Base

EMAIL_PATTERN = re.compile(r"^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$")
USERNAME_PATTERN = re.compile(r"^[A-Za-z0-9_.-]{3,50}$")


def utc_now() -> datetime:
    """Return the current timezone-aware UTC timestamp."""
    return datetime.now(timezone.utc)


class UserRole(str, Enum):
    """Supported authorization roles in ApprovaFlow AI."""

    EMPLOYEE = "employee"
    MANAGER = "manager"
    ADMIN = "admin"


class RiskLevel(str, Enum):
    """Risk classification levels produced by the AI risk analyzer."""

    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"


class InvoiceStatus(str, Enum):
    """Lifecycle states of an invoice in the approval workflow."""

    PENDING_MANAGER = "pending_manager"
    ESCALATED_ADMIN = "escalated_admin"
    APPROVED = "approved"
    REJECTED = "rejected"


# ---------------------------------------------------------------------------
# SQLAlchemy ORM Models
# ---------------------------------------------------------------------------


class User(Base):
    """Application user with role-based access control."""

    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    username: Mapped[str] = mapped_column(String(50), unique=True, index=True, nullable=False)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    full_name: Mapped[str] = mapped_column(String(120), nullable=False)
    hashed_password: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[UserRole] = mapped_column(
        SQLEnum(UserRole), default=UserRole.EMPLOYEE, nullable=False, index=True
    )
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, nullable=False
    )

    submitted_invoices: Mapped[list["Invoice"]] = relationship(
        "Invoice",
        back_populates="submitted_by",
        foreign_keys="Invoice.submitted_by_id",
    )
    reviewed_invoices: Mapped[list["Invoice"]] = relationship(
        "Invoice",
        back_populates="reviewed_by",
        foreign_keys="Invoice.reviewed_by_id",
    )
    activities: Mapped[list["InvoiceActivity"]] = relationship(
        "InvoiceActivity",
        back_populates="actor",
    )


class Invoice(Base):
    """Submitted invoice with AI risk evaluation and approval state."""

    __tablename__ = "invoices"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    invoice_number: Mapped[str] = mapped_column(
        String(64), unique=True, index=True, nullable=False
    )
    vendor_name: Mapped[str] = mapped_column(String(150), index=True, nullable=False)
    vendor_tax_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    category: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    amount: Mapped[float] = mapped_column(Float, nullable=False)
    currency: Mapped[str] = mapped_column(String(3), default="USD", nullable=False)
    invoice_date: Mapped[date] = mapped_column(Date, nullable=False)
    due_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    department: Mapped[Optional[str]] = mapped_column(String(80), nullable=True)
    payment_method: Mapped[str] = mapped_column(
        String(40), default="bank_transfer", nullable=False
    )
    is_urgent: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    attachment_url: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)

    # AI Risk Analysis outputs
    risk_score: Mapped[float] = mapped_column(Float, nullable=False)
    risk_level: Mapped[RiskLevel] = mapped_column(
        SQLEnum(RiskLevel), nullable=False, index=True
    )
    risk_reasons: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    ai_summary: Mapped[str] = mapped_column(Text, nullable=False)
    recommended_action: Mapped[str] = mapped_column(String(120), nullable=False)

    # Workflow & decision tracking
    status: Mapped[InvoiceStatus] = mapped_column(
        SQLEnum(InvoiceStatus), nullable=False, index=True
    )
    is_auto_approved: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    submitted_by_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id"), nullable=False, index=True
    )
    reviewed_by_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("users.id"), nullable=True
    )
    review_comment: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    reviewed_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )

    submitted_by: Mapped["User"] = relationship(
        "User",
        back_populates="submitted_invoices",
        foreign_keys=[submitted_by_id],
    )
    reviewed_by: Mapped[Optional["User"]] = relationship(
        "User",
        back_populates="reviewed_invoices",
        foreign_keys=[reviewed_by_id],
    )
    activities: Mapped[list["InvoiceActivity"]] = relationship(
        "InvoiceActivity",
        back_populates="invoice",
        order_by="InvoiceActivity.created_at.asc(), InvoiceActivity.id.asc()",
        cascade="all, delete-orphan",
    )


class InvoiceActivity(Base):
    """Immutable audit trail entry for every invoice lifecycle event."""

    __tablename__ = "invoice_activities"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    invoice_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("invoices.id", ondelete="CASCADE"), nullable=False, index=True
    )
    actor_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("users.id"), nullable=True
    )
    actor_role: Mapped[str] = mapped_column(String(32), nullable=False)
    action: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    previous_status: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    new_status: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    details: Mapped[str] = mapped_column(Text, nullable=False)
    metadata_json: Mapped[Optional[dict[str, Any]]] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, nullable=False
    )

    invoice: Mapped["Invoice"] = relationship("Invoice", back_populates="activities")
    actor: Mapped[Optional["User"]] = relationship("User", back_populates="activities")


# ---------------------------------------------------------------------------
# Pydantic Schemas (Structured JSON Input/Output)
# ---------------------------------------------------------------------------


class UserCreate(BaseModel):
    """Payload for registering a new user account."""

    username: str = Field(..., min_length=3, max_length=50, examples=["jdoe"])
    email: str = Field(..., max_length=255, examples=["jdoe@approvaflow.ai"])
    full_name: str = Field(..., min_length=2, max_length=120, examples=["Jane Doe"])
    password: str = Field(..., min_length=6, max_length=72, examples=["StrongPass123!"])
    role: UserRole = Field(default=UserRole.EMPLOYEE)

    @field_validator("username")
    @classmethod
    def validate_username(cls, value: str) -> str:
        """Ensure username contains only safe alphanumeric or punctuation characters."""
        cleaned = value.strip()
        if not USERNAME_PATTERN.match(cleaned):
            raise ValueError(
                "Username must be 3-50 characters and contain only letters, numbers, '.', '_', or '-'."
            )
        return cleaned.lower()

    @field_validator("email")
    @classmethod
    def validate_email(cls, value: str) -> str:
        """Validate email format without external dependencies."""
        cleaned = value.strip().lower()
        if not EMAIL_PATTERN.match(cleaned):
            raise ValueError("Invalid email address format.")
        return cleaned


class UserLogin(BaseModel):
    """Payload for JSON-based user authentication."""

    username: str = Field(..., min_length=3, max_length=255, description="Username or email")
    password: str = Field(..., min_length=1, max_length=72)


class UserRoleUpdate(BaseModel):
    """Payload for updating a user's authorization role."""

    role: UserRole


class UserOut(BaseModel):
    """Public user representation returned by the API."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
    email: str
    full_name: str
    role: UserRole
    is_active: bool
    created_at: datetime


class Token(BaseModel):
    """JWT access token response."""

    access_token: str
    token_type: str = "bearer"
    expires_in: int
    user: UserOut


class RiskAnalysisResult(BaseModel):
    """Structured output produced by the AI invoice risk analysis agent."""

    risk_score: float = Field(..., ge=0.0, le=100.0)
    risk_level: RiskLevel
    risk_factors: list[str] = Field(default_factory=list)
    confidence: float = Field(..., ge=0.0, le=1.0)
    summary: str
    recommended_action: str
    routing_target: Literal["auto_approve", "manager_review", "admin_escalation"]
    analysis_provider: str = "approvaflow_hybrid_agent"


class InvoiceSubmit(BaseModel):
    """Payload for submitting a new invoice for AI risk analysis and routing."""

    invoice_number: Optional[str] = Field(
        default=None,
        max_length=64,
        description="Optional unique invoice reference; auto-generated if omitted.",
        examples=["INV-2026-1042"],
    )
    vendor_name: str = Field(..., min_length=2, max_length=150, examples=["Acme Cloud Services"])
    vendor_tax_id: Optional[str] = Field(default=None, max_length=64, examples=["US-94-3829104"])
    category: str = Field(..., min_length=2, max_length=64, examples=["software"])
    description: str = Field(
        ...,
        min_length=5,
        max_length=2000,
        examples=["Annual SaaS subscription renewal for engineering analytics."],
    )
    amount: float = Field(..., gt=0, examples=[450.0])
    currency: str = Field(default="USD", min_length=3, max_length=3, examples=["USD"])
    invoice_date: date = Field(..., examples=["2026-12-18"])
    due_date: Optional[date] = Field(default=None, examples=["2027-01-17"])
    department: Optional[str] = Field(default=None, max_length=80, examples=["Engineering"])
    payment_method: str = Field(default="bank_transfer", max_length=40, examples=["bank_transfer"])
    is_urgent: bool = Field(default=False)
    attachment_url: Optional[str] = Field(default=None, max_length=500)

    @field_validator("currency")
    @classmethod
    def normalize_currency(cls, value: str) -> str:
        """Normalize currency code to uppercase 3-letter ISO format."""
        cleaned = value.strip().upper()
        if not cleaned.isalpha() or len(cleaned) != 3:
            raise ValueError("Currency must be a 3-letter ISO code (e.g., USD, EUR).")
        return cleaned

    @field_validator("category", "payment_method", "vendor_name", "description")
    @classmethod
    def strip_text(cls, value: str) -> str:
        """Trim surrounding whitespace from text fields."""
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Field cannot be blank.")
        return cleaned

    @model_validator(mode="after")
    def validate_dates(self) -> "InvoiceSubmit":
        """Ensure due_date is not earlier than invoice_date."""
        if self.due_date is not None and self.due_date < self.invoice_date:
            raise ValueError("due_date cannot be earlier than invoice_date.")
        return self


class InvoiceDecisionRequest(BaseModel):
    """Payload for a manager or admin approval/rejection decision."""

    decision: Literal["approve", "reject"]
    comment: Optional[str] = Field(default=None, max_length=1000)


class InvoiceActivityOut(BaseModel):
    """Structured activity log item for an invoice."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    invoice_id: int
    actor_id: Optional[int]
    actor_role: str
    actor_username: Optional[str] = None
    action: str
    previous_status: Optional[str]
    new_status: Optional[str]
    details: str
    metadata_json: Optional[dict[str, Any]]
    created_at: datetime


class InvoiceOut(BaseModel):
    """Full structured invoice response including AI risk analysis and activity trail."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    invoice_number: str
    vendor_name: str
    vendor_tax_id: Optional[str]
    category: str
    description: str
    amount: float
    currency: str
    invoice_date: date
    due_date: Optional[date]
    department: Optional[str]
    payment_method: str
    is_urgent: bool
    attachment_url: Optional[str]
    risk_score: float
    risk_level: RiskLevel
    risk_reasons: list[str]
    ai_summary: str
    recommended_action: str
    status: InvoiceStatus
    is_auto_approved: bool
    submitted_by_id: int
    reviewed_by_id: Optional[int]
    review_comment: Optional[str]
    reviewed_at: Optional[datetime]
    created_at: datetime
    updated_at: datetime
    submitted_by: UserOut
    reviewed_by: Optional[UserOut] = None
    activities: list[InvoiceActivityOut] = Field(default_factory=list)


class InvoiceListResponse(BaseModel):
    """Paginated list of invoices."""

    total: int
    items: list[InvoiceOut]


class DashboardStatsOut(BaseModel):
    """Structured workflow metrics summary."""

    total_invoices: int
    auto_approved_count: int
    approved_count: int
    pending_manager_count: int
    escalated_admin_count: int
    rejected_count: int
    total_amount: float
    high_risk_amount: float
