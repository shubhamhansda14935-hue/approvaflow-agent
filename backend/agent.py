"""AI invoice risk analysis agent for ApprovaFlow AI."""

import json
import os
import urllib.error
import urllib.request
from datetime import date, timedelta
from typing import Optional

from sqlalchemy import func
from sqlalchemy.orm import Session

try:
    from .models import Invoice, InvoiceStatus, InvoiceSubmit, RiskAnalysisResult, RiskLevel, User
except ImportError:
    from models import Invoice, InvoiceStatus, InvoiceSubmit, RiskAnalysisResult, RiskLevel, User

HIGH_RISK_PAYMENT_METHODS = {"crypto", "cryptocurrency", "gift_card", "prepaid_card"}
ELEVATED_PAYMENT_METHODS = {"wire", "wire_transfer", "cash", "check"}
HIGH_SCRUTINY_CATEGORIES = {"consulting", "legal", "executive", "miscellaneous", "other"}
SUSPICIOUS_KEYWORDS = (
    "urgent wire",
    "override",
    "bypass",
    "confidential",
    "personal",
    "gift card",
    "crypto",
    "bitcoin",
    "cash advance",
    "no receipt",
)

LOW_RISK_MAX_SCORE = 35.0
HIGH_RISK_MIN_SCORE = 70.0


def _classify_score(score: float) -> tuple[RiskLevel, str, str]:
    """Map numeric risk score to risk level, routing target, and recommended action."""
    if score < LOW_RISK_MAX_SCORE:
        return (
            RiskLevel.LOW,
            "auto_approve",
            "Auto-approve invoice immediately",
        )
    if score < HIGH_RISK_MIN_SCORE:
        return (
            RiskLevel.MEDIUM,
            "manager_review",
            "Route to Manager for review and approval",
        )
    return (
        RiskLevel.HIGH,
        "admin_escalation",
        "Escalate to Admin for compliance review and decision",
    )


def _evaluate_deterministic_signals(
    payload: InvoiceSubmit,
    db: Session,
    submitted_by: User,
) -> RiskAnalysisResult:
    """Evaluate multi-factor financial, vendor, behavioral, and policy risk signals."""
    score = 0.0
    factors: list[str] = []

    amount = float(payload.amount)
    payment_method = payload.payment_method.strip().lower()
    category = payload.category.strip().lower()
    description_lower = payload.description.strip().lower()
    vendor_normalized = payload.vendor_name.strip().lower()

    # 1. Invoice amount exposure
    if amount <= 1000:
        score += 5.0
        factors.append(f"Low invoice amount ({payload.currency} {amount:,.2f}).")
    elif amount <= 5000:
        score += 18.0
        factors.append(f"Moderate invoice amount ({payload.currency} {amount:,.2f}).")
    elif amount <= 20000:
        score += 35.0
        factors.append(f"Elevated invoice amount ({payload.currency} {amount:,.2f}).")
    elif amount <= 50000:
        score += 52.0
        factors.append(f"High-value invoice ({payload.currency} {amount:,.2f}).")
    else:
        score += 65.0
        factors.append(f"Very high-value invoice exceeding 50,000 ({payload.currency} {amount:,.2f}).")

    # 2. Payment rail risk
    if payment_method in HIGH_RISK_PAYMENT_METHODS:
        score += 35.0
        factors.append(f"High-risk non-reversible payment method '{payload.payment_method}'.")
    elif payment_method in ELEVATED_PAYMENT_METHODS:
        score += 18.0
        factors.append(f"Elevated-control payment method '{payload.payment_method}'.")

    # 3. Vendor tax verification
    if not payload.vendor_tax_id or not payload.vendor_tax_id.strip():
        if amount > 2000:
            score += 14.0
            factors.append("Missing vendor tax ID on invoice over 2,000.")
        else:
            score += 4.0
            factors.append("Vendor tax ID not provided.")

    # 4. Historical vendor baseline & duplicate detection from SQLite
    vendor_approved_stats = (
        db.query(
            func.count(Invoice.id),
            func.avg(Invoice.amount),
        )
        .filter(
            func.lower(Invoice.vendor_name) == vendor_normalized,
            Invoice.status == InvoiceStatus.APPROVED,
        )
        .first()
    )
    approved_count = int(vendor_approved_stats[0] or 0)
    avg_vendor_amount = float(vendor_approved_stats[1] or 0.0)

    if approved_count == 0:
        if amount > 3000:
            score += 10.0
            factors.append("New or unverified vendor with significant invoice amount.")
        else:
            score += 4.0
            factors.append("First-time vendor submission.")
    elif avg_vendor_amount > 0 and amount > avg_vendor_amount * 2.5 and amount > 1000:
        score += 18.0
        factors.append(
            f"Amount is {amount / avg_vendor_amount:.1f}x higher than vendor's historical average "
            f"({payload.currency} {avg_vendor_amount:,.2f})."
        )

    thirty_days_ago = payload.invoice_date - timedelta(days=30)
    duplicate_match = (
        db.query(Invoice.id)
        .filter(
            func.lower(Invoice.vendor_name) == vendor_normalized,
            Invoice.amount == amount,
            Invoice.invoice_date >= thirty_days_ago,
        )
        .first()
    )
    if duplicate_match is not None:
        score += 28.0
        factors.append("Potential duplicate invoice: matching vendor and exact amount within 30 days.")

    # 5. Urgency & date anomalies
    if payload.is_urgent:
        score += 12.0
        factors.append("Invoice flagged as urgent/rush payment.")

    today = date.today()
    if payload.invoice_date > today:
        score += 12.0
        factors.append("Invoice date is set in the future.")
    elif (today - payload.invoice_date).days > 90:
        score += 8.0
        factors.append("Invoice date is backdated by more than 90 days.")

    if payload.invoice_date.weekday() >= 5 and amount > 5000:
        score += 8.0
        factors.append("High-value invoice dated on a weekend.")

    # 6. Category & text anomalies
    if category in HIGH_SCRUTINY_CATEGORIES:
        score += 8.0
        factors.append(f"Category '{payload.category}' requires heightened policy scrutiny.")

    matched_keywords = [kw for kw in SUSPICIOUS_KEYWORDS if kw in description_lower]
    if matched_keywords:
        score += min(25.0, 15.0 + 5.0 * len(matched_keywords))
        factors.append(
            f"Suspicious language detected in description: {', '.join(matched_keywords)}."
        )

    if len(payload.description.strip()) < 15:
        score += 8.0
        factors.append("Overly brief or vague invoice description.")

    if amount >= 5000 and amount % 1000 == 0:
        score += 6.0
        factors.append("Large round-dollar amount heuristic triggered.")

    # Submitter trust note (only informational when admin/manager submits routine items)
    if submitted_by.role.value in {"manager", "admin"} and score >= 35.0:
        factors.append(f"Submitted by {submitted_by.role.value}; standard risk thresholds still enforced.")

    clamped_score = round(min(100.0, max(0.0, score)), 2)
    risk_level, routing_target, recommended_action = _classify_score(clamped_score)

    summary = (
        f"AI risk evaluation scored this {payload.currency} {amount:,.2f} invoice from "
        f"'{payload.vendor_name}' at {clamped_score:.1f}/100 ({risk_level.value.upper()} risk). "
        f"Primary driver(s): {factors[0]}"
    )

    confidence = round(min(0.98, 0.78 + 0.03 * min(len(factors), 6)), 2)

    return RiskAnalysisResult(
        risk_score=clamped_score,
        risk_level=risk_level,
        risk_factors=factors,
        confidence=confidence,
        summary=summary,
        recommended_action=recommended_action,
        routing_target=routing_target,
        analysis_provider="approvaflow_rule_agent",
    )


def _try_llm_refinement(
    payload: InvoiceSubmit,
    baseline: RiskAnalysisResult,
) -> Optional[RiskAnalysisResult]:
    """Optionally enrich risk analysis with an OpenAI-compatible model if OPENAI_API_KEY is set."""
    api_key = os.getenv("OPENAI_API_KEY")
    if not api_key:
        return None

    model = os.getenv("OPENAI_MODEL", "gpt-4o-mini")
    base_url = os.getenv("OPENAI_BASE_URL", "https://api.openai.com/v1").rstrip("/")

    prompt_payload = {
        "invoice": payload.model_dump(mode="json"),
        "baseline_signals": baseline.model_dump(mode="json"),
    }
    request_body = json.dumps(
        {
            "model": model,
            "temperature": 0.1,
            "response_format": {"type": "json_object"},
            "messages": [
                {
                    "role": "system",
                    "content": (
                        "You are an enterprise financial risk auditor for ApprovaFlow AI. "
                        "Given an invoice and baseline risk signals, return strict JSON with keys: "
                        "risk_score (0-100 float), risk_factors (list of concise strings), "
                        "confidence (0-1 float), summary (concise 1-2 sentence string)."
                    ),
                },
                {"role": "user", "content": json.dumps(prompt_payload)},
            ],
        }
    ).encode("utf-8")

    req = urllib.request.Request(
        url=f"{base_url}/chat/completions",
        data=request_body,
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {api_key}",
        },
        method="POST",
    )

    try:
        with urllib.request.urlopen(req, timeout=8) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        content = data["choices"][0]["message"]["content"]
        parsed = json.loads(content)

        llm_score = float(parsed.get("risk_score", baseline.risk_score))
        # Blend LLM score with deterministic policy score so policy guardrails remain consistent.
        blended_score = round(min(100.0, max(0.0, 0.6 * baseline.risk_score + 0.4 * llm_score)), 2)
        risk_level, routing_target, recommended_action = _classify_score(blended_score)

        llm_factors = parsed.get("risk_factors")
        factors = (
            [str(item) for item in llm_factors if str(item).strip()]
            if isinstance(llm_factors, list) and llm_factors
            else baseline.risk_factors
        )
        summary = str(parsed.get("summary") or baseline.summary).strip()
        confidence = float(parsed.get("confidence", baseline.confidence))
        confidence = round(min(1.0, max(0.0, confidence)), 2)

        return RiskAnalysisResult(
            risk_score=blended_score,
            risk_level=risk_level,
            risk_factors=factors,
            confidence=confidence,
            summary=summary,
            recommended_action=recommended_action,
            routing_target=routing_target,
            analysis_provider=f"approvaflow_hybrid_llm:{model}",
        )
    except (urllib.error.URLError, TimeoutError, KeyError, ValueError, json.JSONDecodeError):
        return None


def analyze_invoice_risk(
    payload: InvoiceSubmit,
    db: Session,
    submitted_by: User,
) -> RiskAnalysisResult:
    """Analyze an invoice and return structured risk scoring and routing guidance."""
    baseline = _evaluate_deterministic_signals(payload=payload, db=db, submitted_by=submitted_by)
    refined = _try_llm_refinement(payload=payload, baseline=baseline)
    return refined if refined is not None else baseline
