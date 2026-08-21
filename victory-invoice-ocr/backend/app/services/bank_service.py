"""
CRUD + analytics for bank transactions. Everything here is local SQL/Python —
no network calls, no AI/LLM API.
"""
import re
import time
from datetime import datetime

from app.db import BankTransaction, SessionLocal, new_id
from app.services.categorization import (
    GIVEN_SECTION, PERSONAL_SECTION, QB_ACCOUNT_INDEX, QB_ACCOUNT_SECTIONS, QB_ACCOUNTS,
    RECEIVED_SECTION, categorize, category_of, load_active_rules,
)

_LOAN_SECTIONS = {RECEIVED_SECTION, GIVEN_SECTION}

_DATE_FORMATS = ["%Y-%m-%d", "%m/%d/%Y", "%m-%d-%Y", "%d/%m/%Y", "%Y/%m/%d"]
_LOAN_COUNTERPARTY = re.compile(r"^Loan (?:Payable|Receivable) — (.+)$")

# Vendors & Parties is meant to be external counterparties only. Some real "Party Name"
# values are actually the bank/card itself (a self-transfer or bill-payment reference,
# e.g. "BOA 0593", "American Express Bill Payment") rather than a vendor — these are
# excluded from vendor_summary() below. A bank keyword is only treated as a bank
# reference when paired with digits (an account reference, e.g. "BOA 0593") or an
# explicit bill/credit-card-payment phrase — "AMEX TRAVEL" or "American Family
# Insurance" still contain a bank keyword but are real vendors and are kept.
_BANK_KEYWORDS = ("boa", "bao", "bank of america", "chase", "citibank", "citi", "us bank", "wells fargo", "amex", "american express")
_BILL_PAYMENT_PHRASES = ("bill payment", "credit card payment", "credit card bill")
# Bare bank names — the party name IS the bank itself (a self-transfer counterparty,
# e.g. "Bank of America", "JP Morgan Chase"), not a real vendor. Exact-match only
# (after trimming/collapsing whitespace) so this never catches a real vendor whose
# name happens to contain a bank word, e.g. "AMEX TRAVEL" or "American Family
# Insurance" — those keep no digits, aren't a bill-payment phrase, and aren't an
# exact bare bank name, so they stay in the vendor list.
_BARE_BANK_NAMES = {
    "boa", "bank of america", "chase", "jp morgan chase", "jpmorgan chase",
    "citibank", "citi", "us bank", "u.s. bank", "wells fargo", "amex", "american express",
}


def _is_bank_reference(party_name: str | None) -> bool:
    name = (party_name or "").lower()
    if not name:
        return False
    normalized = re.sub(r"\s+", " ", name).strip()
    if normalized in _BARE_BANK_NAMES:
        return True
    if any(phrase in name for phrase in _BILL_PAYMENT_PHRASES):
        return True
    has_bank_keyword = any(kw in name for kw in _BANK_KEYWORDS)
    has_digits = bool(re.search(r"\d", name))
    return has_bank_keyword and has_digits


def _parse_month_key(date_str: str) -> str | None:
    if not date_str:
        return None
    for fmt in _DATE_FORMATS:
        try:
            return datetime.strptime(date_str.strip(), fmt).strftime("%Y-%m")
        except ValueError:
            continue
    return None


def _row_to_dict(row: BankTransaction) -> dict:
    return {
        "id": row.id,
        "upload_batch_id": row.upload_batch_id,
        "created_at": row.created_at,
        "date": row.date,
        "bank_account_no": row.bank_account_no,
        "bank_account_flagged": row.bank_account_flagged,
        "property_name": row.property_name,
        "entity_name": row.entity_name,
        "function_name": row.function_name,
        "party_name": row.party_name,
        "description": row.description,
        "amount": row.amount,
        "qb_account": row.qb_account,
        "category": category_of(row.qb_account),
        "status": row.status,
        "matched_rule_id": row.matched_rule_id,
        "function_matched": row.function_matched,
        "is_personal": row.is_personal,
        "manually_edited": row.manually_edited,
        "excluded_from_totals": row.excluded_from_totals,
    }


def import_transactions(rows: list[dict]) -> dict:
    batch_id = new_id()
    inserted = 0
    matched = 0
    needs_review = 0
    flagged_accounts = 0
    rules = load_active_rules()  # fetched once for the whole batch — see load_active_rules()
    with SessionLocal() as db:
        for r in rows:
            excluded = bool(r.get("excluded_from_totals"))
            # Excluded rows (specific personal-card Bank Account No. refs) never run
            # through categorize() — no QB Account/Category is assigned at all, so
            # they show blank in the transaction table rather than looking like a
            # real categorized business expense.
            if excluded:
                result = {"qb_account": None, "status": "excluded", "matched_rule_id": None, "function_matched": False, "is_personal": False}
            else:
                result = categorize(r.get("function_name"), r.get("party_name"), r.get("description"), rules)
            txn = BankTransaction(
                id=new_id(),
                upload_batch_id=batch_id,
                created_at=time.time(),
                date=r.get("date"),
                bank_account_no=r.get("bank_account_no") or None,
                bank_account_flagged=bool(r.get("bank_account_flagged")),
                property_name=r.get("property_name") or None,
                entity_name=r.get("entity_name") or None,
                function_name=r.get("function_name") or None,
                party_name=r.get("party_name") or None,
                description=r.get("description") or None,
                amount=r.get("amount") or 0.0,
                qb_account=result["qb_account"],
                status=result["status"],
                matched_rule_id=result["matched_rule_id"],
                function_matched=result["function_matched"],
                is_personal=result["is_personal"],
                manually_edited=False,
                excluded_from_totals=bool(r.get("excluded_from_totals")),
            )
            db.add(txn)
            inserted += 1
            if r.get("bank_account_flagged"):
                flagged_accounts += 1
            if result["status"] == "needs_review":
                needs_review += 1
            elif result["status"] != "excluded":
                matched += 1
        db.commit()
    return {
        "batch_id": batch_id, "inserted": inserted, "matched": matched,
        "needs_review": needs_review, "bank_account_flagged_count": flagged_accounts,
    }


def list_transactions(property_name=None, entity=None, status=None, category=None, q=None) -> list[dict]:
    with SessionLocal() as db:
        query = db.query(BankTransaction)
        if property_name and property_name != "All Properties":
            query = query.filter(BankTransaction.property_name == property_name)
        if entity and entity != "All Entities":
            query = query.filter(BankTransaction.entity_name == entity)
        if status and status != "All":
            query = query.filter(BankTransaction.status == status)
        rows = query.order_by(BankTransaction.date.desc().nullslast()).all()

    if category and category != "All Categories":
        rows = [r for r in rows if category_of(r.qb_account) == category]

    if q:
        needle = q.lower()
        rows = [
            r for r in rows
            if needle in (r.party_name or "").lower()
            or needle in (r.description or "").lower()
            or needle in (r.qb_account or "").lower()
            or needle in (r.function_name or "").lower()
        ]
    return [_row_to_dict(r) for r in rows]


def update_transaction(txn_id: str, qb_account: str) -> dict | None:
    with SessionLocal() as db:
        row = db.get(BankTransaction, txn_id)
        if row is None:
            return None
        row.qb_account = qb_account
        row.status = "matched"
        row.is_personal = QB_ACCOUNT_INDEX.get(qb_account, {}).get("section") == PERSONAL_SECTION
        row.manually_edited = True
        db.commit()
        db.refresh(row)
        return _row_to_dict(row)


def distinct_values(column: str) -> list[str]:
    col = {"property": BankTransaction.property_name, "entity": BankTransaction.entity_name}[column]
    with SessionLocal() as db:
        values = db.query(col).filter(col.isnot(None), col != "").distinct().all()
    return sorted({v[0] for v in values if v[0]})


def _filtered_rows(db, property_name=None, entity=None):
    query = db.query(BankTransaction)
    if property_name and property_name != "All Properties":
        query = query.filter(BankTransaction.property_name == property_name)
    if entity and entity != "All Entities":
        query = query.filter(BankTransaction.entity_name == entity)
    return [r for r in query.all() if not r.excluded_from_totals]


def coa_summary(property_name=None, entity=None) -> list[dict]:
    with SessionLocal() as db:
        rows = _filtered_rows(db, property_name, entity)

    totals = {acct: {"amount": 0.0, "count": 0} for acct in QB_ACCOUNTS}
    for r in rows:
        if r.status == "needs_review" or not r.qb_account:
            continue
        acct = r.qb_account if r.qb_account in totals else "Uncategorized"
        totals[acct]["amount"] += r.amount
        totals[acct]["count"] += 1

    return [
        {"account": acct, "amount": round(v["amount"], 2), "count": v["count"]}
        for acct, v in totals.items() if v["count"] > 0
    ]


def coa_pivot(property_name=None, entity=None) -> dict:
    """Full sectioned matrix (every account, including zero-activity ones) —
    matches the reference mockup's pivot table (section header rows + total row)."""
    with SessionLocal() as db:
        rows = _filtered_rows(db, property_name, entity)

    totals = {acct: {"amount": 0.0, "count": 0} for acct in QB_ACCOUNTS}
    for r in rows:
        if r.status == "needs_review" or not r.qb_account:
            continue
        acct = r.qb_account if r.qb_account in totals else "Uncategorized"
        totals[acct]["amount"] += r.amount
        totals[acct]["count"] += 1

    sections = []
    grand_total = 0.0
    for sec in QB_ACCOUNT_SECTIONS:
        accounts = []
        section_total = 0.0
        for code, name in sec["accounts"]:
            amt = round(totals[name]["amount"], 2)
            accounts.append({"code": code, "name": name, "amount": amt, "count": totals[name]["count"]})
            section_total += amt
        sections.append({"section": sec["section"], "accounts": accounts, "section_total": round(section_total, 2)})
        grand_total += section_total

    return {"sections": sections, "grand_total": round(grand_total, 2)}


def vendor_summary(property_name=None, entity=None) -> list[dict]:
    with SessionLocal() as db:
        rows = _filtered_rows(db, property_name, entity)

    parties: dict[str, dict] = {}
    for r in rows:
        if _is_bank_reference(r.party_name):
            continue
        name = r.party_name or "Unknown"
        p = parties.setdefault(name, {"party_name": name, "count": 0, "total_amount": 0.0, "categorized_count": 0})
        p["count"] += 1
        p["total_amount"] += r.amount
        if r.status != "needs_review":
            p["categorized_count"] += 1

    out = []
    for p in parties.values():
        p["total_amount"] = round(p["total_amount"], 2)
        p["categorization_pct"] = round(100 * p["categorized_count"] / p["count"], 1) if p["count"] else 0.0
        out.append(p)
    out.sort(key=lambda p: abs(p["total_amount"]), reverse=True)
    return out


def related_party_loans(property_name=None, entity=None) -> list[dict]:
    """Aggregates transactions matched to a 'Loan Payable/Receivable — {Counterparty}'
    account by counterparty. Positive amounts = cash received (increases what Victory
    owes); negative amounts = cash given/repaid (increases what's owed to Victory).
    Counterparties: KBM Realty, Bonita Harrison, Sunshine, 3rd Eye Builders, True North
    Property Mgt, Robinhood Account, Northern Trust — real, from Victory's actual data."""
    with SessionLocal() as db:
        rows = _filtered_rows(db, property_name, entity)

    counterparties: dict[str, dict] = {}
    for r in rows:
        if not r.qb_account or QB_ACCOUNT_INDEX.get(r.qb_account, {}).get("section") not in _LOAN_SECTIONS:
            continue
        m = _LOAN_COUNTERPARTY.match(r.qb_account)
        name = m.group(1) if m else r.qb_account
        name = re.sub(r"\s*\(Related Party\)$", "", name)
        c = counterparties.setdefault(name, {"party": name, "received": 0.0, "given": 0.0, "count": 0})
        c["count"] += 1
        if r.amount >= 0:
            c["received"] += r.amount
        else:
            c["given"] += -r.amount

    out = []
    for c in counterparties.values():
        c["received"] = round(c["received"], 2)
        c["given"] = round(c["given"], 2)
        c["net"] = round(c["received"] - c["given"], 2)
        out.append(c)
    out.sort(key=lambda c: c["party"])
    return out


def personal_expense_summary(property_name=None, entity=None) -> dict:
    with SessionLocal() as db:
        rows = _filtered_rows(db, property_name, entity)

    flagged = [r for r in rows if r.is_personal]
    by_account: dict[str, dict] = {}
    for r in flagged:
        a = by_account.setdefault(r.qb_account, {"account": r.qb_account, "amount": 0.0, "count": 0})
        a["amount"] += r.amount
        a["count"] += 1

    accounts = sorted(
        [{"account": a["account"], "category": category_of(a["account"]), "amount": round(a["amount"], 2), "count": a["count"]} for a in by_account.values()],
        key=lambda a: abs(a["amount"]), reverse=True,
    )
    return {
        "total_amount": round(sum(a["amount"] for a in accounts), 2),
        "total_count": sum(a["count"] for a in accounts),
        "by_account": accounts,
    }


def _breakdown(rows, key: str) -> list[dict]:
    groups: dict[str, dict] = {}
    for r in rows:
        name = getattr(r, key) or "Unassigned"
        g = groups.setdefault(name, {"name": name, "inflow": 0.0, "outflow": 0.0, "count": 0, "categorized": 0})
        g["count"] += 1
        if r.amount >= 0:
            g["inflow"] += r.amount
        else:
            g["outflow"] += -r.amount
        if r.status != "needs_review":
            g["categorized"] += 1

    out = []
    for g in groups.values():
        g["net"] = round(g["inflow"] - g["outflow"], 2)
        g["inflow"] = round(g["inflow"], 2)
        g["outflow"] = round(g["outflow"], 2)
        g["categorized_pct"] = round(100 * g["categorized"] / g["count"], 1) if g["count"] else 0.0
        out.append(g)
    out.sort(key=lambda g: g["name"])
    return out


def dashboard_kpis(property_name=None, entity=None) -> dict:
    with SessionLocal() as db:
        rows = _filtered_rows(db, property_name, entity)

    total_inflow = sum(r.amount for r in rows if r.amount >= 0)
    total_outflow = sum(-r.amount for r in rows if r.amount < 0)
    total_count = len(rows)
    categorized_count = sum(1 for r in rows if r.status != "needs_review")
    needs_review_count = total_count - categorized_count

    status_counts = {"matched": 0, "recurring": 0, "needs_review": 0}
    for r in rows:
        status_counts[r.status] = status_counts.get(r.status, 0) + 1

    trend: dict[str, dict] = {}
    for r in rows:
        month = _parse_month_key(r.date or "")
        if not month:
            continue
        t = trend.setdefault(month, {"month": month, "inflow": 0.0, "outflow": 0.0})
        if r.amount >= 0:
            t["inflow"] += r.amount
        else:
            t["outflow"] += -r.amount
    net_cash_trend = sorted(
        [{"month": m, "inflow": round(v["inflow"], 2), "outflow": round(v["outflow"], 2),
          "net": round(v["inflow"] - v["outflow"], 2)} for m, v in trend.items()],
        key=lambda x: x["month"],
    )

    insights = []
    uncategorized_amount = sum(abs(r.amount) for r in rows if r.status == "needs_review")
    if needs_review_count:
        insights.append({
            "cls": "warn", "icon": "⚠️",
            "title": f"{needs_review_count} transaction{'s' if needs_review_count != 1 else ''} need review",
            "body": f"Totaling ${uncategorized_amount:,.0f} in uncategorized activity — no rule matched Function Name, Party Name, or Description.",
        })

    unrecognized_function = sum(1 for r in rows if r.function_name and not r.function_matched)
    if unrecognized_function:
        insights.append({
            "cls": "warn", "icon": "🏷️",
            "title": f"{unrecognized_function} unrecognized Function Name{'s' if unrecognized_function != 1 else ''}",
            "body": "These didn't match the Function Name mapping table exactly — likely new vendors, typos, or one-off entries. Some may still have been categorized via the Party/Description fallback.",
        })

    for g in _breakdown(rows, "entity_name"):
        if g["net"] < 0 and g["name"] != "Unassigned":
            insights.append({
                "cls": "risk", "icon": "🔻",
                "title": f"{g['name']} net cash negative this period",
                "body": f"Outflow (${g['outflow']:,.0f}) exceeds inflow (${g['inflow']:,.0f}) — net ${g['net']:,.0f}.",
            })

    personal = personal_expense_summary(property_name, entity)
    if personal["total_count"]:
        insights.append({
            "cls": "risk", "icon": "🚩",
            "title": f"${abs(personal['total_amount']):,.0f} in personal expenses run through business account(s)",
            "body": f"{personal['total_count']} transaction(s) flagged to Owner Draw — Personal categories. Recommend separating personal and business banking.",
        })

    flagged_count = sum(1 for r in rows if r.bank_account_flagged)
    if flagged_count:
        insights.append({
            "cls": "risk", "icon": "🚩",
            "title": f"{flagged_count} transaction{'s' if flagged_count != 1 else ''} with a suspicious Bank Account No.",
            "body": "One or more uploaded rows have an account reference that doesn't look pre-shortened — check the Bank Categorization table.",
        })
    if total_count and categorized_count == total_count:
        insights.append({
            "cls": "good", "icon": "✅",
            "title": "All transactions categorized",
            "body": "Every transaction in this view has a Chart of Accounts mapping — nothing pending review.",
        })

    loans = related_party_loans(property_name, entity)
    net_owed_by_victory = round(sum(l["net"] for l in loans), 2)

    return {
        "total_inflow": round(total_inflow, 2),
        "total_outflow": round(total_outflow, 2),
        "net_cash_position": round(total_inflow - total_outflow, 2),
        "total_transactions": total_count,
        "categorized_pct": round(100 * categorized_count / total_count, 1) if total_count else 0.0,
        "needs_review_count": needs_review_count,
        "unrecognized_function_count": unrecognized_function,
        "status_counts": status_counts,
        "coa_breakdown": coa_summary(property_name, entity),
        "net_cash_trend": net_cash_trend,
        "insights": insights,
        "entity_breakdown": _breakdown(rows, "entity_name"),
        "property_breakdown": _breakdown(rows, "property_name"),
        "personal_expense": personal,
        "related_party_loans": loans,
        "related_party_net_owed_by_victory": net_owed_by_victory,
    }
