"""FastAPI application entrypoint and routes for ApprovaFlow AI."""

from contextlib import asynccontextmanager
from typing import Any, Optional
from uuid import uuid4

from fastapi import Depends, FastAPI, HTTPException, Query, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import func, or_
from sqlalchemy.orm import Session, joinedload, selectinload

try:
    from .agent import analyze_invoice_risk
    from .auth import (
        authenticate_user,
        create_access_token,
        get_current_user,
        hash_password,
        require_roles,
    )
    from .database import engine, get_db, init_db
    from .models import (
        DashboardStatsOut,
        Invoice,
        InvoiceActivity,
        InvoiceActivityOut,
        InvoiceDecisionRequest,
        InvoiceListResponse,
        InvoiceOut,
        InvoiceStatus,
        InvoiceSubmit,
        RiskLevel,
        Token,
        User,
        UserCreate,
        UserLogin,
        UserOut,
        UserRole,
        UserRoleUpdate,
        utc_now,
    )
except ImportError:
    from agent import analyze_invoice_risk
    from auth import (
        authenticate_user,
        create_access_token,
        get_current_user,
        hash_password,
        require_roles,
    )
    from database import engine, get_db, init_db
    from models import (
        DashboardStatsOut,
        Invoice,
        InvoiceActivity,
        InvoiceActivityOut,
        InvoiceDecisionRequest,
        InvoiceListResponse,
        InvoiceOut,
        InvoiceStatus,
        InvoiceSubmit,
        RiskLevel,
        Token,
        User,
        UserCreate,
        UserLogin,
        UserOut,
        UserRole,
        UserRoleUpdate,
        utc_now,
    )


@asynccontextmanager
async def lifespan(_: FastAPI):
    """Initialize SQLite schema on application startup and release connections on shutdown."""
    init_db()
    yield
    engine.dispose()


app = FastAPI(
    title="ApprovaFlow AI",
    description="AI-powered invoice risk analysis and role-based approval workflow API.",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------------------------------------------------------------------------
# Internal Helpers
# ---------------------------------------------------------------------------


def _build_token_response(user: User) -> Token:
    """Issue a signed JWT response payload for an authenticated user."""
    access_token, expires_in = create_access_token(
        subject=user.username,
        role=user.role,
        user_id=user.id,
    )
    return Token(
        access_token=access_token,
        token_type="bearer",
        expires_in=expires_in,
        user=UserOut.model_validate(user),
    )


def _record_activity(
    db: Session,
    invoice_id: int,
    actor_id: Optional[int],
    actor_role: str,
    action: str,
    details: str,
    previous_status: Optional[str] = None,
    new_status: Optional[str] = None,
    metadata_json: Optional[dict[str, Any]] = None,
) -> InvoiceActivity:
    """Append an activity log entry to the database session."""
    entry = InvoiceActivity(
        invoice_id=invoice_id,
        actor_id=actor_id,
        actor_role=actor_role,
        action=action,
        previous_status=previous_status,
        new_status=new_status,
        details=details,
        metadata_json=metadata_json,
    )
    db.add(entry)
    return entry


def _serialize_activity(activity: InvoiceActivity) -> InvoiceActivityOut:
    """Convert an InvoiceActivity ORM model to a structured Pydantic response."""
    return InvoiceActivityOut(
        id=activity.id,
        invoice_id=activity.invoice_id,
        actor_id=activity.actor_id,
        actor_role=activity.actor_role,
        actor_username=activity.actor.username if activity.actor else None,
        action=activity.action,
        previous_status=activity.previous_status,
        new_status=activity.new_status,
        details=activity.details,
        metadata_json=activity.metadata_json,
        created_at=activity.created_at,
    )


def _serialize_invoice(invoice: Invoice) -> InvoiceOut:
    """Convert an Invoice ORM model (with relations) to a structured Pydantic response."""
    return InvoiceOut(
        id=invoice.id,
        invoice_number=invoice.invoice_number,
        vendor_name=invoice.vendor_name,
        vendor_tax_id=invoice.vendor_tax_id,
        category=invoice.category,
        description=invoice.description,
        amount=invoice.amount,
        currency=invoice.currency,
        invoice_date=invoice.invoice_date,
        due_date=invoice.due_date,
        department=invoice.department,
        payment_method=invoice.payment_method,
        is_urgent=invoice.is_urgent,
        attachment_url=invoice.attachment_url,
        risk_score=invoice.risk_score,
        risk_level=invoice.risk_level,
        risk_reasons=invoice.risk_reasons,
        ai_summary=invoice.ai_summary,
        recommended_action=invoice.recommended_action,
        status=invoice.status,
        is_auto_approved=invoice.is_auto_approved,
        submitted_by_id=invoice.submitted_by_id,
        reviewed_by_id=invoice.reviewed_by_id,
        review_comment=invoice.review_comment,
        reviewed_at=invoice.reviewed_at,
        created_at=invoice.created_at,
        updated_at=invoice.updated_at,
        submitted_by=UserOut.model_validate(invoice.submitted_by),
        reviewed_by=UserOut.model_validate(invoice.reviewed_by) if invoice.reviewed_by else None,
        activities=[_serialize_activity(item) for item in invoice.activities],
    )


def _load_invoice_or_404(invoice_id: int, db: Session) -> Invoice:
    """Fetch an invoice with its submitter, reviewer, and activity history or raise 404."""
    invoice = (
        db.query(Invoice)
        .options(
            joinedload(Invoice.submitted_by),
            joinedload(Invoice.reviewed_by),
            selectinload(Invoice.activities).joinedload(InvoiceActivity.actor),
        )
        .filter(Invoice.id == invoice_id)
        .first()
    )
    if invoice is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Invoice {invoice_id} not found.",
        )
    return invoice


def _ensure_invoice_read_access(invoice: Invoice, current_user: User) -> None:
    """Ensure employees can only view their own invoices while managers/admins see all."""
    if current_user.role == UserRole.EMPLOYEE and invoice.submitted_by_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Employees can only view invoices they submitted.",
        )


def _generate_invoice_number() -> str:
    """Generate a unique invoice reference number when none is supplied."""
    stamp = utc_now().strftime("%Y%m%d")
    suffix = uuid4().hex[:6].upper()
    return f"INV-{stamp}-{suffix}"


# ---------------------------------------------------------------------------
# Health & Auth Endpoints
# ---------------------------------------------------------------------------


@app.get("/health", tags=["System"])
def health_check() -> dict[str, str]:
    """Return service health status."""
    return {"status": "ok", "service": "ApprovaFlow AI"}


@app.post(
    "/auth/register",
    response_model=UserOut,
    status_code=status.HTTP_201_CREATED,
    tags=["Authentication"],
)
def register_user(payload: UserCreate, db: Session = Depends(get_db)) -> UserOut:
    """Register a new Employee, Manager, or Admin user."""
    existing = (
        db.query(User)
        .filter(or_(User.username == payload.username, User.email == payload.email))
        .first()
    )
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A user with that username or email already exists.",
        )

    user = User(
        username=payload.username,
        email=payload.email,
        full_name=payload.full_name.strip(),
        hashed_password=hash_password(payload.password),
        role=payload.role,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return UserOut.model_validate(user)


@app.post("/auth/login", response_model=Token, tags=["Authentication"])
def login_json(payload: UserLogin, db: Session = Depends(get_db)) -> Token:
    """Authenticate with JSON credentials and return a JWT bearer token."""
    user = authenticate_user(db, payload.username, payload.password)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username/email or password.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User account is inactive.",
        )
    return _build_token_response(user)


@app.post("/auth/token", response_model=Token, tags=["Authentication"])
def login_oauth_form(
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: Session = Depends(get_db),
) -> Token:
    """OAuth2 password-flow endpoint used by Swagger UI Authorize and form clients."""
    user = authenticate_user(db, form_data.username, form_data.password)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User account is inactive.",
        )
    return _build_token_response(user)


@app.get("/auth/me", response_model=UserOut, tags=["Authentication"])
def get_me(current_user: User = Depends(get_current_user)) -> UserOut:
    """Return the currently authenticated user's profile."""
    return UserOut.model_validate(current_user)


@app.get("/users", response_model=list[UserOut], tags=["Users"])
def list_users(
    _: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> list[UserOut]:
    """List all registered users (Admin only)."""
    users = db.query(User).order_by(User.id.asc()).all()
    return [UserOut.model_validate(u) for u in users]


@app.patch("/users/{user_id}/role", response_model=UserOut, tags=["Users"])
def update_user_role(
    user_id: int,
    payload: UserRoleUpdate,
    _: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> UserOut:
    """Update a user's role (Admin only)."""
    user = db.query(User).filter(User.id == user_id).first()
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"User {user_id} not found.",
        )
    user.role = payload.role
    db.commit()
    db.refresh(user)
    return UserOut.model_validate(user)


# ---------------------------------------------------------------------------
# Invoice Submission, Risk Routing, Decision & History Endpoints
# ---------------------------------------------------------------------------


@app.post(
    "/invoices",
    response_model=InvoiceOut,
    status_code=status.HTTP_201_CREATED,
    tags=["Invoices"],
)
def submit_invoice(
    payload: InvoiceSubmit,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> InvoiceOut:
    """Submit an invoice, run AI risk analysis, route approval, and record activity history."""
    invoice_number = (
        payload.invoice_number.strip()
        if payload.invoice_number and payload.invoice_number.strip()
        else _generate_invoice_number()
    )

    duplicate_number = (
        db.query(Invoice.id).filter(Invoice.invoice_number == invoice_number).first()
    )
    if duplicate_number is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Invoice number '{invoice_number}' already exists.",
        )

    risk_result = analyze_invoice_risk(payload=payload, db=db, submitted_by=current_user)
    now = utc_now()

    if risk_result.risk_level == RiskLevel.LOW:
        initial_status = InvoiceStatus.APPROVED
        is_auto_approved = True
        reviewed_at = now
        review_comment = "Automatically approved by AI risk engine (low risk)."
        routing_action = "auto_approved"
        routing_details = (
            f"Low risk score ({risk_result.risk_score:.1f}/100). "
            "Invoice automatically approved without manual intervention."
        )
    elif risk_result.risk_level == RiskLevel.MEDIUM:
        initial_status = InvoiceStatus.PENDING_MANAGER
        is_auto_approved = False
        reviewed_at = None
        review_comment = None
        routing_action = "routed_to_manager"
        routing_details = (
            f"Medium risk score ({risk_result.risk_score:.1f}/100). "
            "Invoice routed to Manager queue for approval."
        )
    else:
        initial_status = InvoiceStatus.ESCALATED_ADMIN
        is_auto_approved = False
        reviewed_at = None
        review_comment = None
        routing_action = "escalated_to_admin"
        routing_details = (
            f"High risk score ({risk_result.risk_score:.1f}/100). "
            "Invoice escalated to Admin for mandatory compliance review."
        )

    invoice = Invoice(
        invoice_number=invoice_number,
        vendor_name=payload.vendor_name,
        vendor_tax_id=payload.vendor_tax_id.strip() if payload.vendor_tax_id else None,
        category=payload.category,
        description=payload.description,
        amount=payload.amount,
        currency=payload.currency,
        invoice_date=payload.invoice_date,
        due_date=payload.due_date,
        department=payload.department.strip() if payload.department else None,
        payment_method=payload.payment_method,
        is_urgent=payload.is_urgent,
        attachment_url=payload.attachment_url,
        risk_score=risk_result.risk_score,
        risk_level=risk_result.risk_level,
        risk_reasons=risk_result.risk_factors,
        ai_summary=risk_result.summary,
        recommended_action=risk_result.recommended_action,
        status=initial_status,
        is_auto_approved=is_auto_approved,
        submitted_by_id=current_user.id,
        reviewed_by_id=None,
        review_comment=review_comment,
        reviewed_at=reviewed_at,
        created_at=now,
        updated_at=now,
    )
    db.add(invoice)
    db.flush()

    _record_activity(
        db=db,
        invoice_id=invoice.id,
        actor_id=current_user.id,
        actor_role=current_user.role.value,
        action="submitted",
        previous_status=None,
        new_status="submitted",
        details=(
            f"Invoice {invoice.invoice_number} for {invoice.currency} {invoice.amount:,.2f} "
            f"submitted by {current_user.username}."
        ),
        metadata_json={"vendor_name": invoice.vendor_name, "category": invoice.category},
    )

    _record_activity(
        db=db,
        invoice_id=invoice.id,
        actor_id=None,
        actor_role="ai_agent",
        action="ai_risk_analyzed",
        previous_status="submitted",
        new_status="submitted",
        details=risk_result.summary,
        metadata_json=risk_result.model_dump(mode="json"),
    )

    _record_activity(
        db=db,
        invoice_id=invoice.id,
        actor_id=None,
        actor_role="ai_agent",
        action=routing_action,
        previous_status="submitted",
        new_status=initial_status.value,
        details=routing_details,
        metadata_json={
            "risk_score": risk_result.risk_score,
            "risk_level": risk_result.risk_level.value,
            "routing_target": risk_result.routing_target,
        },
    )

    db.commit()
    loaded = _load_invoice_or_404(invoice.id, db)
    return _serialize_invoice(loaded)


@app.get("/invoices", response_model=InvoiceListResponse, tags=["Invoices"])
def list_invoices(
    status_filter: Optional[InvoiceStatus] = Query(default=None, alias="status"),
    risk_level: Optional[RiskLevel] = Query(default=None),
    vendor_name: Optional[str] = Query(default=None),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=200),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> InvoiceListResponse:
    """List invoices visible to the current user's role with optional filters."""
    query = db.query(Invoice).options(
        joinedload(Invoice.submitted_by),
        joinedload(Invoice.reviewed_by),
        selectinload(Invoice.activities).joinedload(InvoiceActivity.actor),
    )

    if current_user.role == UserRole.EMPLOYEE:
        query = query.filter(Invoice.submitted_by_id == current_user.id)

    if status_filter is not None:
        query = query.filter(Invoice.status == status_filter)
    if risk_level is not None:
        query = query.filter(Invoice.risk_level == risk_level)
    if vendor_name:
        query = query.filter(func.lower(Invoice.vendor_name).contains(vendor_name.strip().lower()))

    total = query.count()
    items = (
        query.order_by(Invoice.created_at.desc(), Invoice.id.desc())
        .offset(skip)
        .limit(limit)
        .all()
    )
    return InvoiceListResponse(
        total=total,
        items=[_serialize_invoice(inv) for inv in items],
    )


@app.get("/invoices/stats/summary", response_model=DashboardStatsOut, tags=["Invoices"])
def get_invoice_stats(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DashboardStatsOut:
    """Return structured workflow metrics scoped by the user's role."""
    base_query = db.query(Invoice)
    if current_user.role == UserRole.EMPLOYEE:
        base_query = base_query.filter(Invoice.submitted_by_id == current_user.id)

    invoices = base_query.all()
    return DashboardStatsOut(
        total_invoices=len(invoices),
        auto_approved_count=sum(1 for inv in invoices if inv.is_auto_approved),
        approved_count=sum(1 for inv in invoices if inv.status == InvoiceStatus.APPROVED),
        pending_manager_count=sum(
            1 for inv in invoices if inv.status == InvoiceStatus.PENDING_MANAGER
        ),
        escalated_admin_count=sum(
            1 for inv in invoices if inv.status == InvoiceStatus.ESCALATED_ADMIN
        ),
        rejected_count=sum(1 for inv in invoices if inv.status == InvoiceStatus.REJECTED),
        total_amount=round(sum(inv.amount for inv in invoices), 2),
        high_risk_amount=round(
            sum(inv.amount for inv in invoices if inv.risk_level == RiskLevel.HIGH), 2
        ),
    )


@app.get("/invoices/{invoice_id}", response_model=InvoiceOut, tags=["Invoices"])
def get_invoice(
    invoice_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> InvoiceOut:
    """Retrieve a single invoice and its complete activity history."""
    invoice = _load_invoice_or_404(invoice_id, db)
    _ensure_invoice_read_access(invoice, current_user)
    return _serialize_invoice(invoice)


@app.get(
    "/invoices/{invoice_id}/history",
    response_model=list[InvoiceActivityOut],
    tags=["Invoices"],
)
def get_invoice_history(
    invoice_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[InvoiceActivityOut]:
    """Retrieve the chronological activity history for an invoice."""
    invoice = _load_invoice_or_404(invoice_id, db)
    _ensure_invoice_read_access(invoice, current_user)
    return [_serialize_activity(item) for item in invoice.activities]


@app.post("/invoices/{invoice_id}/decision", response_model=InvoiceOut, tags=["Invoices"])
def decide_invoice(
    invoice_id: int,
    payload: InvoiceDecisionRequest,
    current_user: User = Depends(require_roles(UserRole.MANAGER, UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> InvoiceOut:
    """Approve or reject an invoice according to role-based escalation rules."""
    invoice = _load_invoice_or_404(invoice_id, db)

    if invoice.status in {InvoiceStatus.APPROVED, InvoiceStatus.REJECTED}:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invoice {invoice.invoice_number} is already finalized ({invoice.status.value}).",
        )

    if (
        invoice.status == InvoiceStatus.ESCALATED_ADMIN
        and current_user.role != UserRole.ADMIN
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="High-risk invoices escalated to Admin require Admin review.",
        )

    if (
        invoice.submitted_by_id == current_user.id
        and current_user.role == UserRole.MANAGER
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Managers cannot approve or reject their own submitted invoices.",
        )

    previous_status = invoice.status.value
    new_status = (
        InvoiceStatus.APPROVED
        if payload.decision == "approve"
        else InvoiceStatus.REJECTED
    )
    action = "approved" if payload.decision == "approve" else "rejected"
    comment = payload.comment.strip() if payload.comment and payload.comment.strip() else None

    now = utc_now()
    invoice.status = new_status
    invoice.reviewed_by_id = current_user.id
    invoice.review_comment = comment
    invoice.reviewed_at = now
    invoice.updated_at = now

    details = f"Invoice {action} by {current_user.role.value} ({current_user.username})."
    if comment:
        details = f"{details} Comment: {comment}"

    _record_activity(
        db=db,
        invoice_id=invoice.id,
        actor_id=current_user.id,
        actor_role=current_user.role.value,
        action=action,
        previous_status=previous_status,
        new_status=new_status.value,
        details=details,
        metadata_json={"comment": comment} if comment else None,
    )

    db.commit()
    updated = _load_invoice_or_404(invoice.id, db)
    return _serialize_invoice(updated)
