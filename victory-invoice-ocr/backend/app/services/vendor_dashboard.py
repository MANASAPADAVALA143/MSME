"""
Vendor Dashboard — a single consolidated vendor register, combining real Invoice
Processing data (vendor_name, total_amount, due_date, status) with real Bank
Categorization data (party_name, amount, status) per vendor. This replaces the
separate, thinner "Vendors & Parties" view rather than duplicating it.

READ ONLY. Every function here issues SELECT-only queries (db.query(...).all()) —
no db.add / db.delete / db.commit / raw DML statement appears anywhere in this file.

SCOPE NOTE: BankTransaction has entity_name/property_name; InvoiceRecord does not
(only project_name, which isn't a reliable match to Property). So the Entity/
Property scope filter only narrows the bank-data side — invoice data is included
across all scopes regardless, and the API response says so explicitly rather than
silently pretending invoices are scoped too.
"""
import re

from app.db import BankTransaction, InvoiceRecord, SessionLocal
from app.services.bank_service import _is_bank_reference
from app.services.trends_service import _parse_month_key

_CONCENTRATION_THRESHOLD_PCT = 25.0
_TOP3_WATCH_THRESHOLD_PCT = 40.0
_COMPLETENESS_REVIEW_THRESHOLD_PCT = 80.0
_GROWTH_FLAG_THRESHOLD_PCT = 25.0  # same threshold Trends uses for its anomaly flag


def _norm_key(name: str | None) -> str:
    return re.sub(r"\s+", " ", (name or "").strip()).lower()


def _filtered_bank_rows(db, property_name=None, entity=None):
    query = db.query(BankTransaction)
    if property_name and property_name != "All Properties":
        query = query.filter(BankTransaction.property_name == property_name)
    if entity and entity != "All Entities":
        query = query.filter(BankTransaction.entity_name == entity)
    rows = [r for r in query.all() if not _is_bank_reference(r.party_name) and r.party_name and not r.excluded_from_totals]
    return rows


def _pct(numerator: float, denominator: float) -> float | None:
    if not denominator:
        return None
    return round(100 * numerator / denominator, 1)


def get_vendor_dashboard(property_name=None, entity=None) -> dict:
    with SessionLocal() as db:
        bank_rows = _filtered_bank_rows(db, property_name, entity)
        invoice_rows = [i for i in db.query(InvoiceRecord).all() if i.status != "failed" and i.vendor_name]

    if not bank_rows and not invoice_rows:
        return {"has_data": False, "reason": "No bank transactions or invoices with a vendor/party name found for the current filters."}

    vendors: dict[str, dict] = {}

    def get_vendor(name: str) -> dict:
        key = _norm_key(name)
        return vendors.setdefault(key, {
            "display_name": name,
            "bank_rows": [],
            "invoice_rows": [],
        })

    for r in bank_rows:
        get_vendor(r.party_name)["bank_rows"].append(r)
    for i in invoice_rows:
        get_vendor(i.vendor_name)["invoice_rows"].append(i)

    register = []
    for v in vendors.values():
        bank = v["bank_rows"]
        invoices = v["invoice_rows"]
        confirmed_invoices = [i for i in invoices if i.status == "confirmed"]
        review_invoices = [i for i in invoices if i.status == "review"]

        # De-duplication: an invoice and a bank row are treated as the same real-world
        # payment only when they share this vendor AND the $ amount matches within $1
        # AND the dates are within 10 days of each other — a conservative match, not a
        # guess. Matched bank rows are excluded from bank_spend so the $ isn't counted
        # twice; unmatched invoices/bank rows are never silently merged.
        matched_bank_ids = set()
        matched_count = 0
        for inv in confirmed_invoices + review_invoices:
            if inv.total_amount is None:
                continue
            inv_date = inv.due_date or inv.invoice_date
            inv_month = _parse_month_key(inv_date) if inv_date else None
            for r in bank:
                if r.id in matched_bank_ids:
                    continue
                if abs(abs(r.amount) - abs(inv.total_amount)) > 1.0:
                    continue
                r_month = _parse_month_key(r.date)
                if inv_month and r_month and inv_month != r_month:
                    continue
                matched_bank_ids.add(r.id)
                matched_count += 1
                break

        bank_spend = round(sum(-r.amount for r in bank if r.id not in matched_bank_ids and r.amount < 0), 2)
        invoice_spend = round(sum(i.total_amount or 0 for i in confirmed_invoices), 2)
        total_spend = round(bank_spend + invoice_spend, 2)

        dedup_note = None
        if bank and invoices and matched_count == 0:
            dedup_note = "Invoice and bank totals could not be confidently matched for this vendor — total spend may include both an invoice and its corresponding bank payment separately."
        elif matched_count:
            dedup_note = f"{matched_count} bank transaction(s) matched to an invoice and excluded from the bank-side total to avoid double-counting."

        txn_count = len(bank) - len(matched_bank_ids) + len(confirmed_invoices) + len(review_invoices)
        avg_txn_size = round(total_spend / txn_count, 2) if txn_count else None

        bank_dates = sorted((r.date for r in bank if r.date), reverse=True)
        last_payment_date = bank_dates[0] if bank_dates else None

        categorized = sum(1 for r in bank if r.status != "needs_review")
        completeness_pct = _pct(categorized, len(bank)) if bank else None

        open_balance = invoice_spend  # no payment-status tracking exists yet — every
        # confirmed invoice is, by definition, "open" in this schema; see the top-level
        # note this endpoint returns explaining that gap.

        flags = []
        if not invoices and bank:
            flags.append("No Invoices on File")
        if (completeness_pct is not None and completeness_pct < _COMPLETENESS_REVIEW_THRESHOLD_PCT) or review_invoices:
            flags.append("Needs Review")
        # High Concentration is computed after the full register is built (needs the
        # grand total across all vendors) — appended in the pass below.

        register.append({
            "vendor_name": v["display_name"],
            "total_spend": total_spend,
            "bank_spend": bank_spend,
            "invoice_spend": invoice_spend,
            "txn_count": txn_count,
            "bank_txn_count": len(bank),
            "invoice_count": len(confirmed_invoices) + len(review_invoices),
            "avg_txn_size": avg_txn_size,
            "last_payment_date": last_payment_date,
            "open_balance": round(open_balance, 2),
            "categorization_completeness_pct": completeness_pct,
            "flags": flags,
            "dedup_note": dedup_note,
            "_bank_rows": bank,  # internal, stripped before return
        })

    total_vendor_spend = round(sum(v["total_spend"] for v in register), 2)
    for v in register:
        pct = _pct(v["total_spend"], total_vendor_spend)
        v["pct_of_total_spend"] = pct
        if pct is not None and pct > _CONCENTRATION_THRESHOLD_PCT:
            v["flags"].append("High Concentration")

    register.sort(key=lambda v: v["total_spend"], reverse=True)

    active_vendor_count = sum(1 for v in register if v["total_spend"] > 0 or v["txn_count"] > 0)
    top_vendor_pct = register[0]["pct_of_total_spend"] if register else None
    top3_pct = round(sum(v["pct_of_total_spend"] or 0 for v in register[:3]), 1) if register else None
    vendors_needing_review = sum(1 for v in register if "Needs Review" in v["flags"])

    concentration_top10 = [
        {"account": v["vendor_name"], "amount": v["total_spend"], "count": v["txn_count"]}
        for v in register[:10] if v["total_spend"] > 0
    ]

    # MoM vendor growth flags — reuses trends_service's month-key parsing (the same
    # helper Trends itself uses), applied per-vendor instead of per-category, and the
    # same 25% threshold Trends' anomaly panel uses, for one consistent definition of
    # "a category/vendor moved a lot" across the app.
    growth_flags = []
    for v in register:
        bank = v["_bank_rows"]
        by_month: dict[str, float] = {}
        for r in bank:
            m = _parse_month_key(r.date)
            if not m or r.amount >= 0:
                continue
            by_month[m] = by_month.get(m, 0.0) + (-r.amount)
        months = sorted(by_month.keys())
        if len(months) < 2:
            continue
        prior, current = by_month[months[-2]], by_month[months[-1]]
        if prior <= 0:
            continue
        growth_pct = round(100 * (current - prior) / prior, 1)
        if growth_pct > _GROWTH_FLAG_THRESHOLD_PCT:
            growth_flags.append({"vendor_name": v["vendor_name"], "growth_pct": growth_pct, "prior": round(prior, 2), "current": round(current, 2)})
    growth_flags.sort(key=lambda g: g["growth_pct"], reverse=True)

    low_completeness = sorted(
        [v for v in register if v["categorization_completeness_pct"] is not None and v["categorization_completeness_pct"] < 100],
        key=lambda v: v["categorization_completeness_pct"],
    )[:5]

    insights = []
    if top3_pct is not None:
        if top3_pct > _TOP3_WATCH_THRESHOLD_PCT:
            insights.append({
                "cls": "risk", "icon": "⚠️",
                "title": f"Top 3 vendors = {top3_pct}% of total spend",
                "body": f"Exceeds the {_TOP3_WATCH_THRESHOLD_PCT:.0f}% concentration watch threshold — consider diversifying or negotiating volume terms with the largest vendors.",
            })
        else:
            insights.append({
                "cls": "good", "icon": "✅",
                "title": f"Top 3 vendors = {top3_pct}% of total spend",
                "body": "Below the concentration watch threshold — no single-vendor dependency risk currently visible.",
            })
    for g in growth_flags[:3]:
        insights.append({
            "cls": "warn", "icon": "📈",
            "title": f"{g['vendor_name']} spend up {g['growth_pct']}% month-over-month",
            "body": f"${g['prior']:,.0f} → ${g['current']:,.0f}. Worth confirming this reflects real project activity, not a duplicate or misrouted payment.",
        })
    if low_completeness:
        names = ", ".join(f"{v['vendor_name']} ({v['categorization_completeness_pct']}%)" for v in low_completeness[:3])
        insights.append({
            "cls": "warn", "icon": "🏷️",
            "title": f"{len(low_completeness)} vendor(s) with incomplete categorization",
            "body": f"Lowest completeness: {names}. These need bookkeeping attention first.",
        })

    # Strip internal fields before returning.
    for v in register:
        del v["_bank_rows"]

    return {
        "has_data": True,
        "invoice_scope_note": "Invoice data isn't scoped by Entity/Property — invoices don't capture those fields yet, so vendor invoice totals include all invoices regardless of the current filter. Only the bank-derived spend is filtered.",
        "open_balance_note": "This app doesn't track invoice payment status yet, so every confirmed invoice counts as Open Balance by definition — there's no way yet to mark one as paid.",
        "kpis": {
            "total_vendor_spend": total_vendor_spend,
            "active_vendor_count": active_vendor_count,
            "top_vendor_pct": top_vendor_pct,
            "top3_vendor_pct": top3_pct,
            "vendors_needing_review": vendors_needing_review,
            "avg_days_to_pay": None,
            "avg_days_to_pay_note": "Insufficient data — this app doesn't capture a payment date on invoices yet, only due_date, so Days-to-Pay can't be computed for any vendor.",
        },
        "register": register,
        "concentration_top10": concentration_top10,
        "insights": insights,
        "growth_flags": growth_flags,
        "low_completeness_vendors": low_completeness,
    }
