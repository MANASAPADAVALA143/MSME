"""
Month-over-month trend reporting. Pure aggregation over the already-categorized
BankTransaction rows — no new categorization logic, no network calls. Reuses
QB_ACCOUNT_SECTIONS/QB_ACCOUNT_INDEX from categorization.py as the single source
of truth for the 18 category groups + Personal Expense Flag.

"Project" in this app is the existing `property_name` field (there's no separate
project entity in the schema) — same filter Chart of Accounts/Vendors already use,
just relabeled here to match how it's used on construction jobs.
"""
import re
from datetime import datetime

from app.db import BankTransaction, SessionLocal
from app.services.categorization import PERSONAL_SECTION, QB_ACCOUNT_INDEX, QB_ACCOUNT_SECTIONS, UNCATEGORIZED

_DATE_FORMATS = ["%Y-%m-%d", "%m/%d/%Y", "%m-%d-%Y", "%d/%m/%Y", "%Y/%m/%d"]

# Sections whose $ totals are inflows — trending up is "good" (green). Every other
# section is expense-like — trending up is "bad" (red). Per spec: "direction of
# 'good' flips by category type, don't just color all increases green."
_INCOME_LIKE_SECTIONS = {"Revenue / Income"}

# Renewal-type categories excluded from the >25% MoM anomaly flag by default, since
# lumpy/seasonal swings here are expected, not a red flag.
_SEASONAL_EXCLUDED_SECTIONS = {"Licenses & Permits", "Insurance"}

ALL_SECTIONS = [sec["section"] for sec in QB_ACCOUNT_SECTIONS if sec["section"] != UNCATEGORIZED]

# Sections most relevant to per-project variance — Category × Project matrix leads
# with these, per spec, but (per spec) still includes every category for completeness.
_PROJECT_PRIORITY_SECTIONS = [
    "Construction — Trades & Materials", "Legal & Professional", "Licenses & Permits", "Insurance",
]


def _parse_month_key(date_str: str | None) -> str | None:
    if not date_str:
        return None
    for fmt in _DATE_FORMATS:
        try:
            return datetime.strptime(date_str.strip(), fmt).strftime("%Y-%m")
        except ValueError:
            continue
    return None


def _section_of(qb_account: str | None) -> str:
    if not qb_account:
        return UNCATEGORIZED
    return QB_ACCOUNT_INDEX.get(qb_account, {}).get("section", UNCATEGORIZED)


def _filtered_rows(db, property_name=None, entity=None):
    query = db.query(BankTransaction)
    if property_name and property_name != "All Properties":
        query = query.filter(BankTransaction.property_name == property_name)
    if entity and entity != "All Entities":
        query = query.filter(BankTransaction.entity_name == entity)
    return [r for r in query.all() if r.status != "needs_review" and r.qb_account and not r.excluded_from_totals]


def _pct_change(current: float, prior: float) -> float | None:
    if prior == 0:
        return None if current == 0 else 100.0
    return round(100.0 * (current - prior) / abs(prior), 1)


def _trend_dir(delta: float) -> str:
    if abs(delta) < 0.005:
        return "flat"
    return "up" if delta > 0 else "down"


def _available_months(rows) -> list[str]:
    months = sorted({m for r in rows if (m := _parse_month_key(r.date))})
    return months


def _section_totals_for_month(rows, month: str) -> dict[str, dict]:
    totals = {sec: {"amount": 0.0, "count": 0} for sec in ALL_SECTIONS}
    for r in rows:
        if _parse_month_key(r.date) != month:
            continue
        sec = _section_of(r.qb_account)
        if sec not in totals:
            continue
        totals[sec]["amount"] += r.amount
        totals[sec]["count"] += 1
    return totals


def _direction_good(section: str, trend: str) -> bool | None:
    if trend == "flat":
        return None
    income_like = section in _INCOME_LIKE_SECTIONS
    going_up = trend == "up"
    return going_up == income_like


def _category_cards(rows, current_month: str, prior_month: str | None) -> list[dict]:
    current = _section_totals_for_month(rows, current_month)
    prior = _section_totals_for_month(rows, prior_month) if prior_month else {sec: {"amount": 0.0, "count": 0} for sec in ALL_SECTIONS}

    cards = []
    for sec in ALL_SECTIONS:
        cur_amt = round(current[sec]["amount"], 2)
        prior_amt = round(prior[sec]["amount"], 2)
        delta = round(cur_amt - prior_amt, 2)
        trend = _trend_dir(delta)
        cards.append({
            "section": sec,
            "current_total": cur_amt,
            "current_count": current[sec]["count"],
            "prior_total": prior_amt if prior_month else None,
            "delta_abs": delta if prior_month else None,
            "delta_pct": _pct_change(cur_amt, prior_amt) if prior_month else None,
            "trend": trend if prior_month else "flat",
            "direction_good": _direction_good(sec, trend) if prior_month else None,
            "is_personal": sec == PERSONAL_SECTION,
        })
    return cards


def _entity_of(name):
    return name or "Unassigned"


def _matrix(rows, month: str, dimension: str, section_filter: list[str] | None = None) -> dict:
    """dimension: 'entity_name' or 'property_name'."""
    sections = section_filter or ALL_SECTIONS
    cols = sorted({_entity_of(getattr(r, dimension)) for r in rows if _parse_month_key(r.date) == month})
    grid = {sec: {c: 0.0 for c in cols} for sec in sections}
    for r in rows:
        if _parse_month_key(r.date) != month:
            continue
        sec = _section_of(r.qb_account)
        if sec not in grid:
            continue
        col = _entity_of(getattr(r, dimension))
        grid[sec][col] = round(grid[sec][col] + r.amount, 2)

    row_totals = {sec: round(sum(grid[sec].values()), 2) for sec in sections}
    col_totals = {c: round(sum(grid[sec][c] for sec in sections), 2) for c in cols}
    grand_total = round(sum(row_totals.values()), 2)

    return {
        "columns": cols,
        "rows": [{"section": sec, "values": grid[sec], "row_total": row_totals[sec]} for sec in sections],
        "col_totals": col_totals,
        "grand_total": grand_total,
    }


def _revenue_mix(rows, month: str) -> dict:
    income_accounts = {
        "Rent Income": "Rent", "Commission Income": "Commission",
        "Management Fee Income": "Mgmt Fee", "Application Fee Income": "Application Fee",
    }
    totals = {label: 0.0 for label in income_accounts.values()}
    other = 0.0
    total = 0.0
    for r in rows:
        if _parse_month_key(r.date) != month or _section_of(r.qb_account) != "Revenue / Income":
            continue
        total += r.amount
        label = income_accounts.get(r.qb_account)
        if label:
            totals[label] += r.amount
        else:
            other += r.amount
    mix = {k: (round(100 * v / total, 1) if total else 0.0) for k, v in totals.items()}
    mix["Other Income"] = round(100 * other / total, 1) if total else 0.0
    top3_pct = round(sum(sorted(([*totals.values(), other]), reverse=True)[:3]) / total * 100, 1) if total else 0.0
    return {"total_revenue": round(total, 2), "mix_pct": mix, "top3_concentration_pct": top3_pct}


def _loan_insights(rows, month: str, prior_month: str | None) -> dict:
    received = {}
    given = {}
    for r in rows:
        if _parse_month_key(r.date) != month:
            continue
        sec = _section_of(r.qb_account)
        if sec == "Loans — Received":
            m = re.match(r"^Loan Payable — (.+)$", r.qb_account)
            name = re.sub(r"\s*\(Related Party\)$", "", m.group(1)) if m else r.qb_account
            received[name] = received.get(name, 0.0) + r.amount
        elif sec == "Loans — Given / Expense":
            m = re.match(r"^Loan Receivable — (.+)$", r.qb_account)
            name = re.sub(r"\s*\(Related Party\)$", "", m.group(1)) if m else r.qb_account
            given[name] = given.get(name, 0.0) + (-r.amount)

    total_received = sum(received.values())
    total_given = sum(given.values())
    largest_lender_pct = round(100 * max(received.values()) / total_received, 1) if received and total_received else 0.0

    revenue = sum(r.amount for r in rows if _parse_month_key(r.date) == month and _section_of(r.qb_account) == "Revenue / Income")
    dependency_ratio = round(total_received / revenue, 3) if revenue else None

    net_current = round(total_received - total_given, 2)
    net_prior = None
    if prior_month:
        pr = sum(v for r in rows if _parse_month_key(r.date) == prior_month and _section_of(r.qb_account) == "Loans — Received" for v in [r.amount])
        pg = sum(-r.amount for r in rows if _parse_month_key(r.date) == prior_month and _section_of(r.qb_account) == "Loans — Given / Expense")
        net_prior = round(pr - pg, 2)

    return {
        "total_loan_inflow": round(total_received, 2),
        "loan_dependency_ratio": dependency_ratio,
        "largest_lender_concentration_pct": largest_lender_pct,
        "net_related_party_position": net_current,
        "net_related_party_position_prior": net_prior,
        "net_related_party_trend": _trend_dir(net_current - net_prior) if net_prior is not None else "flat",
    }


def _pct_of(numerator: float, denominator: float) -> float | None:
    if not denominator:
        return None
    return round(100 * numerator / denominator, 1)


def _by_dimension_totals(rows, month: str, section: str, dimension: str) -> list[dict]:
    totals: dict[str, float] = {}
    for r in rows:
        if _parse_month_key(r.date) != month or _section_of(r.qb_account) != section:
            continue
        key = _entity_of(getattr(r, dimension))
        totals[key] = totals.get(key, 0.0) + r.amount
    return sorted(
        [{"name": k, "amount": round(v, 2)} for k, v in totals.items()],
        key=lambda x: abs(x["amount"]), reverse=True,
    )


def _highlights(rows, month: str, prior_month: str | None) -> dict:
    rev = sum(r.amount for r in rows if _parse_month_key(r.date) == month and _section_of(r.qb_account) == "Revenue / Income")
    total_outflow = sum(-r.amount for r in rows if _parse_month_key(r.date) == month and r.amount < 0)

    def section_total(section, m=month):
        return sum(r.amount for r in rows if _parse_month_key(r.date) == m and _section_of(r.qb_account) == section)

    mortgage_total = section_total("Mortgage")
    payroll_total = section_total("Payroll")
    cc_total = section_total("Credit Card Payments")
    bank_fees_total = section_total("Bank Transfers / Fees")
    bank_fees_prior = section_total("Bank Transfers / Fees", prior_month) if prior_month else None
    insurance_total = section_total("Insurance")
    legal_total = section_total("Legal & Professional")
    legal_prior = section_total("Legal & Professional", prior_month) if prior_month else None
    pm_total = section_total("Property Management / Real Estate Ops")
    rent_income = section_total("Revenue / Income")  # includes all income; used as denominator context only
    rent_expense_total = section_total("Rent Expense")
    taxes_total = section_total("Taxes")
    licenses_total = section_total("Licenses & Permits")
    utilities_total = section_total("Utilities")
    security_total = section_total("Security")
    construction_total = section_total("Construction — Trades & Materials")
    cleaning_total = section_total("Cleaning & Maintenance")
    other_total = section_total("Other / Unclassified (business)")
    other_prior = section_total("Other / Unclassified (business)", prior_month) if prior_month else None
    personal_total = section_total(PERSONAL_SECTION)

    total_spend_current = sum(-r.amount for r in rows if _parse_month_key(r.date) == month and r.amount < 0)
    total_spend_prior = sum(-r.amount for r in rows if prior_month and _parse_month_key(r.date) == prior_month and r.amount < 0)
    other_share_current = _pct_of(abs(other_total), total_spend_current)
    other_share_prior = _pct_of(abs(other_prior), total_spend_prior) if prior_month else None
    other_share_growing = (
        other_share_current is not None and other_share_prior is not None and other_share_current > other_share_prior
    )

    return {
        "revenue": _revenue_mix(rows, month),
        "loans": _loan_insights(rows, month, prior_month),
        "mortgage": {
            "total": round(mortgage_total, 2),
            "pct_of_rent_income": _pct_of(abs(mortgage_total), rent_income),
            "by_property": _by_dimension_totals(rows, month, "Mortgage", "property_name"),
        },
        "payroll": {
            "total": round(payroll_total, 2),
            "pct_of_revenue": _pct_of(abs(payroll_total), rev),
        },
        "credit_card": {
            "total": round(cc_total, 2),
            "pct_of_total_outflow": _pct_of(abs(cc_total), total_outflow),
        },
        "bank_fees": {
            "total": round(bank_fees_total, 2),
            "trending_up": bank_fees_prior is not None and bank_fees_total < bank_fees_prior - 0.005,
            "note": "Rising bank fees can signal overdrafts or bounced payments.",
        },
        "insurance": {
            "total": round(insurance_total, 2),
            "pct_of_revenue": _pct_of(abs(insurance_total), rev),
            "by_type": _by_dimension_totals(rows, month, "Insurance", "property_name"),
        },
        "legal_professional": {
            "total": round(legal_total, 2),
            "spike_flag": legal_prior is not None and abs(_pct_change(legal_total, legal_prior) or 0) > 25,
            "by_entity": _by_dimension_totals(rows, month, "Legal & Professional", "entity_name"),
            "by_project": _by_dimension_totals(rows, month, "Legal & Professional", "property_name"),
        },
        "property_management": {
            "total": round(pm_total, 2),
            "pct_of_rent_income": _pct_of(abs(pm_total), rent_income),
        },
        "rent_expense": {
            "total": round(rent_expense_total, 2),
            "by_entity": _by_dimension_totals(rows, month, "Rent Expense", "entity_name"),
        },
        "taxes": {
            "total": round(taxes_total, 2),
            "by_property": _by_dimension_totals(rows, month, "Taxes", "property_name"),
            "pct_of_revenue": _pct_of(abs(taxes_total), rev),
        },
        "licenses_permits": {
            "total": round(licenses_total, 2),
            "note": "Expected to be lumpy/seasonal — flagged only if a spike doesn't align with a known renewal window.",
        },
        "utilities": {
            "total": round(utilities_total, 2),
            "by_property": _by_dimension_totals(rows, month, "Utilities", "property_name"),
            "occupancy_correlation": None,
            "occupancy_note": "Not available — this app does not currently capture occupancy data. Add an occupancy source to enable this correlation.",
        },
        "security": {
            "total": round(security_total, 2),
            "by_property": _by_dimension_totals(rows, month, "Security", "property_name"),
        },
        "construction": {
            "total": round(construction_total, 2),
            "by_project": _by_dimension_totals(rows, month, "Construction — Trades & Materials", "property_name"),
            "budget_variance": None,
            "budget_note": "Not available — this app does not currently capture project budgets. Add a budget source per project to enable spend-vs-budget and spend-velocity-vs-completion metrics.",
        },
        "cleaning_maintenance": {
            "total": round(cleaning_total, 2),
            "by_property": _by_dimension_totals(rows, month, "Cleaning & Maintenance", "property_name"),
        },
        "other_unclassified": {
            "total": round(other_total, 2),
            "share_of_spend_pct": other_share_current,
            "share_growing": other_share_growing,
            "note": "Growing share indicates categorization rules likely need updating — not a normal expense trend.",
        },
        "personal_expense_flag": {
            "total": round(personal_total, 2),
            "pct_of_total_outflow": _pct_of(abs(personal_total), total_outflow),
            "by_entity": _by_dimension_totals(rows, month, PERSONAL_SECTION, "entity_name"),
        },
    }


def _anomalies(cards: list[dict]) -> list[dict]:
    out = []
    for c in cards:
        if c["delta_pct"] is None:
            continue
        if abs(c["delta_pct"]) <= 25:
            continue
        seasonal = c["section"] in _SEASONAL_EXCLUDED_SECTIONS
        out.append({
            "section": c["section"],
            "delta_abs": c["delta_abs"],
            "delta_pct": c["delta_pct"],
            "seasonal_expected": seasonal,
            "prompt": (
                f"{c['section']} moved {c['delta_pct']:+.1f}% month-over-month "
                f"({'expected renewal/seasonal swing' if seasonal else 'check for a driving cause'})."
                if seasonal else
                f"{c['section']} moved {c['delta_pct']:+.1f}% (${c['delta_abs']:,.0f}) month-over-month — "
                f"check for a rate change, one-off transaction, new vendor, or categorization drift."
            ),
        })
    out.sort(key=lambda a: abs(a["delta_pct"]), reverse=True)
    return out


def get_trends(property_name=None, entity=None, period: str | None = None) -> dict:
    with SessionLocal() as db:
        rows = _filtered_rows(db, property_name, entity)

    months = _available_months(rows)
    if not months:
        return {"insufficient_data": True, "reason": "No categorized transactions found for the current filters.", "periods_available": []}

    current_month = period if period in months else months[-1]
    idx = months.index(current_month)
    prior_month = months[idx - 1] if idx > 0 else None

    if prior_month is None:
        return {
            "insufficient_data": True,
            "reason": "Only one period of data uploaded so far — need at least 2 months to compute a month-over-month trend.",
            "periods_available": months,
            "current_period": current_month,
        }

    cards = _category_cards(rows, current_month, prior_month)

    return {
        "insufficient_data": False,
        "periods_available": months,
        "current_period": current_month,
        "prior_period": prior_month,
        "categories": cards,
        "highlights": _highlights(rows, current_month, prior_month),
        "matrix_entity": _matrix(rows, current_month, "entity_name"),
        "matrix_project": _matrix(rows, current_month, "property_name", section_filter=None),
        "anomalies": _anomalies(cards),
    }
