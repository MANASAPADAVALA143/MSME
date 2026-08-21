"""
Real (non-demo) executive reporting: Category KPIs, Category x Entity/Property
breakdown matrices, and a CEO Overview — all computed from actual categorized
BankTransaction rows already in the database.

READ ONLY. Every function here issues SELECT-only queries (db.query(...).all()) —
no db.add / db.delete / db.commit / raw DML statement appears anywhere in this file.
Given the recent accidental data-loss incident, this file is aggregation-only by
design: it has no code path that can modify a row.
"""
from app.db import BankTransaction, SessionLocal
from app.services.categorization import PERSONAL_SECTION, QB_ACCOUNT_SECTIONS, QB_ACCOUNTS, UNCATEGORIZED, category_of
from app.services import trends_service, vendor_dashboard
from app.services.trends_service import _parse_month_key, _pct_change

_BREAKDOWN_ROW_LIMIT = 15

BUSINESS_SECTIONS = [sec["section"] for sec in QB_ACCOUNT_SECTIONS if sec["section"] not in (PERSONAL_SECTION, UNCATEGORIZED)]
ALL_GROUPS = BUSINESS_SECTIONS + [PERSONAL_SECTION]

_REVENUE = "Revenue / Income"
_CONSTRUCTION = "Construction — Trades & Materials"
_PAYROLL = "Payroll"
_OTHER_UNCLASSIFIED = "Other / Unclassified (business)"
_MORTGAGE = "Mortgage"
_CC = "Credit Card Payments"
_INSURANCE = "Insurance"
_TAXES = "Taxes"
_RECEIVED = "Loans — Received"
_GIVEN = "Loans — Given / Expense"


def _filtered_rows(db, property_name=None, entity=None):
    query = db.query(BankTransaction)
    if property_name and property_name != "All Properties":
        query = query.filter(BankTransaction.property_name == property_name)
    if entity and entity != "All Entities":
        query = query.filter(BankTransaction.entity_name == entity)
    return [r for r in query.all() if r.status != "needs_review" and r.qb_account and not r.excluded_from_totals]


def _pct(numerator: float, denominator: float) -> float | None:
    if not denominator:
        return None
    return round(100 * numerator / denominator, 1)


def category_kpis(property_name=None, entity=None) -> dict:
    with SessionLocal() as db:
        rows = _filtered_rows(db, property_name, entity)

    if not rows:
        return {"has_data": False, "reason": "No categorized transactions found for the current filters."}

    # Net $ per group (can be positive for a normally-expense group if it contains
    # refunds/reversals — e.g. an insurance refund row) AND true outflow $ per group,
    # computed per-transaction rather than derived from the net total. A group's net
    # total is NOT a safe stand-in for its outflow: some "personal" flagged rows in the
    # real data are positive (reimbursements), which would silently zero out a
    # max(0, -net) style outflow calculation even though real outflow rows exist.
    group_totals = {g: 0.0 for g in ALL_GROUPS}
    group_outflow = {g: 0.0 for g in ALL_GROUPS}
    for r in rows:
        sec = category_of(r.qb_account)
        if sec not in group_totals:
            continue
        group_totals[sec] += r.amount
        if r.amount < 0:
            group_outflow[sec] += -r.amount

    revenue = group_totals.get(_REVENUE, 0.0)

    business_outflow = sum(v for g, v in group_outflow.items() if g != PERSONAL_SECTION)
    personal_outflow = group_outflow.get(PERSONAL_SECTION, 0.0)
    total_outflow_incl_personal = business_outflow + personal_outflow

    construction_outflow = group_outflow.get(_CONSTRUCTION, 0.0)
    payroll_outflow = group_outflow.get(_PAYROLL, 0.0)
    overhead_outflow = group_outflow.get(_OTHER_UNCLASSIFIED, 0.0)
    debt_outflow = group_outflow.get(_MORTGAGE, 0.0) + group_outflow.get(_CC, 0.0)
    insurance_tax_outflow = group_outflow.get(_INSURANCE, 0.0) + group_outflow.get(_TAXES, 0.0)

    received = max(0.0, group_totals.get(_RECEIVED, 0.0))
    given = group_outflow.get(_GIVEN, 0.0)
    related_party_net_exposure = round(received - given, 2)

    kpis = {
        "total_revenue": round(revenue, 2),
        "total_outflow": round(total_outflow_incl_personal, 2),
        "construction_spend_ratio_pct": _pct(construction_outflow, business_outflow),
        "payroll_overhead_ratio_pct": _pct(payroll_outflow + overhead_outflow, business_outflow),
        "debt_service_load_pct": _pct(debt_outflow, business_outflow),
        "related_party_loan_exposure": related_party_net_exposure,
        "insurance_tax_load_pct": _pct(insurance_tax_outflow, business_outflow),
        "personal_spend_leakage_pct": _pct(personal_outflow, total_outflow_incl_personal),
    }

    spend_mix = []
    for g in ALL_GROUPS:
        outflow_amt = group_outflow.get(g, 0.0)
        if outflow_amt <= 0:
            continue
        spend_mix.append({
            "group": g,
            "amount": round(outflow_amt, 2),
            "pct_of_total_outflow": _pct(outflow_amt, total_outflow_incl_personal),
        })
    spend_mix.sort(key=lambda x: x["amount"], reverse=True)

    key_ratios = [
        {"ratio": "Revenue / Total Outflow", "value": round(revenue / total_outflow_incl_personal, 2) if total_outflow_incl_personal else None,
         "meaning": "Outflow exceeds revenue" if total_outflow_incl_personal and revenue < total_outflow_incl_personal else "Revenue covers outflow"},
        {"ratio": "Construction / Payroll", "value": round(construction_outflow / payroll_outflow, 2) if payroll_outflow else None,
         "meaning": "Trade spend relative to labor & overhead"},
        {"ratio": "Debt Service / Revenue", "value": _pct(debt_outflow, revenue), "meaning": "Share of revenue going to debt payments", "is_pct": True},
        {"ratio": "Personal / Business Outflow", "value": _pct(personal_outflow, business_outflow), "meaning": "Personal spend as % of clean business spend", "is_pct": True},
    ]

    group_totals_detail = []
    for g in ALL_GROUPS:
        amt = group_totals.get(g, 0.0)
        outflow_amt = group_outflow.get(g, 0.0)
        group_totals_detail.append({
            "group": g,
            "amount": round(amt, 2),
            "pct_of_total_outflow": _pct(outflow_amt, total_outflow_incl_personal) if outflow_amt else None,
            "pct_of_revenue": _pct(abs(amt), revenue) if revenue else None,
        })

    return {
        "has_data": True,
        "kpis": kpis,
        "spend_mix": spend_mix,
        "key_ratios": key_ratios,
        "group_totals": group_totals_detail,
        "transaction_count": len(rows),
    }


def _rank_with_other(counter: dict[str, float], total: float, limit: int = _BREAKDOWN_ROW_LIMIT) -> dict:
    ranked = sorted(counter.items(), key=lambda kv: kv[1], reverse=True)
    top = ranked[:limit]
    rest = ranked[limit:]
    rows = [{"name": k, "amount": round(v, 2), "pct": _pct(v, total)} for k, v in top]
    if rest:
        other_sum = sum(v for _, v in rest)
        rows.append({"name": f"Other ({len(rest)} more)", "amount": round(other_sum, 2), "pct": _pct(other_sum, total), "is_other": True})
    return {"rows": rows, "distinct_count": len(counter), "shown_count": len(top)}


def expense_breakdown(property_name=None, entity=None) -> dict:
    """Slices the same real spend data (the exact row set category_kpis() uses —
    same _filtered_rows() call, same exclusion of needs_review rows, same true
    per-transaction outflow, not net) across every dimension in the dataset.
    Section 1 (By Category) and Section 5 (By Party Name) are NOT recomputed here —
    they reuse category_kpis()'s spend_mix and vendor_dashboard()'s register
    directly, so there is exactly one calculation for each, not a second slightly
    different one."""
    with SessionLocal() as db:
        rows = _filtered_rows(db, property_name, entity)

    if not rows:
        return {"has_data": False, "reason": "No categorized transactions found for the current filters."}

    ck = category_kpis(property_name=property_name, entity=entity)
    total_outflow = ck["kpis"]["total_outflow"]

    def outflow_by(attr_fn):
        counter: dict[str, float] = {}
        for r in rows:
            if r.amount >= 0:
                continue
            key = attr_fn(r) or "Unassigned"
            counter[key] = counter.get(key, 0.0) + (-r.amount)
        return counter

    by_function_name = _rank_with_other(outflow_by(lambda r: r.function_name), total_outflow)
    by_entity = _rank_with_other(outflow_by(lambda r: r.entity_name), total_outflow, limit=_BREAKDOWN_ROW_LIMIT)
    by_property = _rank_with_other(outflow_by(lambda r: r.property_name), total_outflow, limit=_BREAKDOWN_ROW_LIMIT)
    by_qb_account = _rank_with_other(outflow_by(lambda r: r.qb_account), total_outflow)

    # By Party Name reuses the Vendor Dashboard's own register/total — that total
    # legitimately differs from total_outflow above (it also includes confirmed
    # invoice $ that may have no matching bank row), so it gets its own denominator
    # rather than being forced against total_outflow.
    vd = vendor_dashboard.get_vendor_dashboard(property_name=property_name, entity=entity)
    if vd.get("has_data"):
        vendor_total = vd["kpis"]["total_vendor_spend"]
        top_vendors = vd["register"][:_BREAKDOWN_ROW_LIMIT]
        rest_vendors = vd["register"][_BREAKDOWN_ROW_LIMIT:]
        party_rows = [{"name": v["vendor_name"], "amount": v["total_spend"], "pct": v["pct_of_total_spend"]} for v in top_vendors]
        if rest_vendors:
            other_sum = round(sum(v["total_spend"] for v in rest_vendors), 2)
            party_rows.append({"name": f"Other ({len(rest_vendors)} more)", "amount": other_sum, "pct": _pct(other_sum, vendor_total), "is_other": True})
        by_party_name = {"rows": party_rows, "distinct_count": len(vd["register"]), "shown_count": len(top_vendors), "total": vendor_total,
                          "note": "Reuses Vendor Dashboard's totals (invoice + bank, de-duplicated) — its total may differ from the bank-only total_outflow used elsewhere on this page."}
    else:
        by_party_name = {"rows": [], "distinct_count": 0, "shown_count": 0, "total": 0, "note": vd.get("reason")}

    # By Period reuses trends_service's month-key parser (the same one Trends and
    # the vendor MoM-growth flags use) rather than a new date-bucketing routine.
    by_month: dict[str, float] = {}
    for r in rows:
        if r.amount >= 0:
            continue
        m = _parse_month_key(r.date)
        if not m:
            continue
        by_month[m] = by_month.get(m, 0.0) + (-r.amount)
    by_period = {
        "rows": [{"name": m, "amount": round(v, 2), "pct": _pct(v, total_outflow)} for m, v in sorted(by_month.items())],
        "distinct_count": len(by_month), "shown_count": len(by_month),
    }

    by_category = {
        "rows": [{"name": s["group"], "amount": s["amount"], "pct": s["pct_of_total_outflow"]} for s in ck["spend_mix"]],
        "distinct_count": len(ck["spend_mix"]), "shown_count": len(ck["spend_mix"]),
    }

    # --- Per-section KPI rows ---

    def _top(section: dict) -> dict | None:
        real_rows = [r for r in section["rows"] if not r.get("is_other")]
        return real_rows[0] if real_rows else None

    top3_concentration = round(sum((r.get("pct") or 0) for r in by_category["rows"][:3] if not r.get("is_other")), 1)
    category_kpi_row = {
        "total_categories_with_activity": by_category["distinct_count"],
        "largest_category": _top(by_category),
        "largest_category_pct": (_top(by_category) or {}).get("pct"),
        "category_concentration_top3_pct": top3_concentration,
    }

    # Needs-review Function Names require the rows category_kpis()/_filtered_rows()
    # deliberately excludes (status == "needs_review") — a second, ALL-rows fetch,
    # scoped identically, used only for this one data-quality KPI.
    with SessionLocal() as db:
        query = db.query(BankTransaction)
        if property_name and property_name != "All Properties":
            query = query.filter(BankTransaction.property_name == property_name)
        if entity and entity != "All Entities":
            query = query.filter(BankTransaction.entity_name == entity)
        needs_review_rows = [r for r in query.all() if r.status == "needs_review"]
    needs_review_function_names = {r.function_name or "Blank" for r in needs_review_rows}
    needs_review_amount = round(sum(abs(r.amount) for r in needs_review_rows), 2)

    function_name_kpi_row = {
        "distinct_function_names_with_activity": by_function_name["distinct_count"],
        "largest_function_name": _top(by_function_name),
        "needs_review_function_name_count": len(needs_review_function_names),
        "needs_review_amount": needs_review_amount,
    }

    # Entity categorization completeness needs matched vs needs_review per entity —
    # again the ALL-rows set (categorized + needs_review), not the outflow-only,
    # needs_review-excluded set used for the ranked $ breakdown above.
    with SessionLocal() as db:
        query = db.query(BankTransaction)
        if property_name and property_name != "All Properties":
            query = query.filter(BankTransaction.property_name == property_name)
        if entity and entity != "All Entities":
            query = query.filter(BankTransaction.entity_name == entity)
        all_rows_for_completeness = query.all()
    entity_totals: dict[str, dict] = {}
    for r in all_rows_for_completeness:
        name = r.entity_name or "Unassigned"
        e = entity_totals.setdefault(name, {"total": 0, "categorized": 0})
        e["total"] += 1
        if r.status != "needs_review":
            e["categorized"] += 1
    entity_completeness = [
        {"name": name, "pct": _pct(e["categorized"], e["total"])}
        for name, e in entity_totals.items() if e["total"] > 0
    ]
    lowest_entity_completeness = min(entity_completeness, key=lambda x: x["pct"] or 100) if entity_completeness else None

    entity_kpi_row = {
        "entity_count": by_entity["distinct_count"],
        "largest_entity": _top(by_entity),
        "entity_concentration_pct": (_top(by_entity) or {}).get("pct"),
        "lowest_categorization_completeness": lowest_entity_completeness,
    }

    property_kpi_row = {
        "property_count": by_property["distinct_count"],
        "largest_property": _top(by_property),
        "property_concentration_pct": (_top(by_property) or {}).get("pct"),
    }

    # Party Name KPIs are a direct reuse of Vendor Dashboard's own KPI numbers —
    # not recomputed here in any form.
    if vd.get("has_data"):
        party_kpi_row = {
            "distinct_party_count": vd["kpis"]["active_vendor_count"],
            "top_party_concentration_pct": vd["kpis"]["top_vendor_pct"],
            "top3_party_concentration_pct": vd["kpis"]["top3_vendor_pct"],
        }
    else:
        party_kpi_row = {"distinct_party_count": 0, "top_party_concentration_pct": None, "top3_party_concentration_pct": None}

    zero_activity_accounts = len(QB_ACCOUNTS) - by_qb_account["distinct_count"]
    qb_account_kpi_row = {
        "distinct_qb_accounts_with_activity": by_qb_account["distinct_count"],
        "largest_qb_account": _top(by_qb_account),
        "qb_accounts_with_zero_activity": max(0, zero_activity_accounts),
        "total_qb_accounts_in_chart": len(QB_ACCOUNTS),
    }

    # MoM volatility reuses trends_service's own _pct_change formula (the exact
    # function Trends' anomaly panel calls), applied to this section's own
    # month-by-month total rather than a new formula.
    month_rows = by_period["rows"]
    volatility = None
    if len(month_rows) >= 2:
        swings = [abs(_pct_change(month_rows[i]["amount"], month_rows[i - 1]["amount"]) or 0) for i in range(1, len(month_rows))]
        volatility = round(max(swings), 1) if swings else None
    period_kpi_row = {
        "total_periods_with_data": len(month_rows),
        "highest_spend_month": max(month_rows, key=lambda r: r["amount"]) if month_rows else None,
        "lowest_spend_month": min(month_rows, key=lambda r: r["amount"]) if month_rows else None,
        "mom_volatility_pct": volatility,
        "mom_volatility_note": None if len(month_rows) >= 2 else "Insufficient data — need at least 2 months to compute a month-over-month swing.",
    }

    return {
        "has_data": True,
        "total_outflow": total_outflow,
        "sections": {
            "by_category": {"kpis": category_kpi_row, **by_category},
            "by_function_name": {"kpis": function_name_kpi_row, **by_function_name},
            "by_entity": {"kpis": entity_kpi_row, **by_entity},
            "by_property": {"kpis": property_kpi_row, **by_property},
            "by_party_name": {"kpis": party_kpi_row, **by_party_name},
            "by_qb_account": {"kpis": qb_account_kpi_row, **by_qb_account},
            "by_period": {"kpis": period_kpi_row, **by_period},
        },
    }


_FUNCTION_MATRIX_ROW_LIMIT = 25


def function_entity_matrix(property_name=None, entity=None, exclude_categories: set[str] | None = None) -> dict:
    """Function Name (rows) x Entity (columns) — same real outflow $ used
    throughout Expense Breakup (true per-transaction outflow, same _filtered_rows()
    row set as category_kpis()/expense_breakdown()), just cross-tabbed by these two
    dimensions instead of ranked as one list each. Function Names beyond the top
    25 by total outflow are rolled into an "Other" row so this stays readable when
    there are 80+ distinct Function Names, same "Other" rollup pattern used
    elsewhere on this page.

    exclude_categories: optional set of Category names to drop entirely (rows AND
    totals) — used by the "excl. CC & Bank Fees" duplicate view so both variants
    share one implementation instead of two copies of this function."""
    with SessionLocal() as db:
        rows = _filtered_rows(db, property_name, entity)

    if not rows:
        return {"has_data": False, "reason": "No categorized transactions found for the current filters."}

    outflow_rows = [r for r in rows if r.amount < 0]
    if exclude_categories:
        outflow_rows = [r for r in outflow_rows if category_of(r.qb_account) not in exclude_categories]
    cols = sorted({r.entity_name or "Unassigned" for r in outflow_rows})

    grid: dict[str, dict[str, float]] = {}
    fn_totals: dict[str, float] = {}
    # A Function Name maps to exactly one QB Account (and therefore one Category)
    # via FUNCTION_NAME_MAP's exact match — same category_of() lookup the rest of
    # the app uses, not a second/different categorization path. Tracked per-row by
    # weight (outflow $) rather than "first seen" so a rare Tier 2/3 fallback
    # mismatch on the same Function Name string doesn't override the real category.
    fn_category_weight: dict[str, dict[str, float]] = {}
    for r in outflow_rows:
        fn = r.function_name or "Unassigned"
        col = r.entity_name or "Unassigned"
        grid.setdefault(fn, {c: 0.0 for c in cols})
        grid[fn][col] += -r.amount
        fn_totals[fn] = fn_totals.get(fn, 0.0) + (-r.amount)
        cat = category_of(r.qb_account) or "Uncategorized"
        weights = fn_category_weight.setdefault(fn, {})
        weights[cat] = weights.get(cat, 0.0) + (-r.amount)
    fn_category = {fn: max(weights.items(), key=lambda kv: kv[1])[0] for fn, weights in fn_category_weight.items()}

    ranked = sorted(fn_totals.items(), key=lambda kv: kv[1], reverse=True)
    top = ranked[:_FUNCTION_MATRIX_ROW_LIMIT]
    rest = ranked[_FUNCTION_MATRIX_ROW_LIMIT:]

    row_defs = [
        {"function_name": fn, "category": fn_category.get(fn), "values": {c: round(grid[fn][c], 2) for c in cols}, "row_total": round(total, 2)}
        for fn, total in top
    ]
    if rest:
        other_values = {c: 0.0 for c in cols}
        for fn, _total in rest:
            for c in cols:
                other_values[c] += grid[fn][c]
        row_defs.append({
            "function_name": f"Other ({len(rest)} more)",
            "category": None,
            "values": {c: round(v, 2) for c, v in other_values.items()},
            "row_total": round(sum(_total for _, _total in rest), 2),
            "is_other": True,
        })

    col_totals = {c: round(sum(grid[fn][c] for fn in grid), 2) for c in cols}
    grand_total = round(sum(fn_totals.values()), 2)

    return {
        "has_data": True,
        "columns": cols,
        "rows": row_defs,
        "col_totals": col_totals,
        "grand_total": grand_total,
        "distinct_function_names": len(fn_totals),
        "shown_function_names": len(top),
    }


_CATEGORY_FN_ROW_LIMIT = 15


def category_function_breakdown(property_name=None, entity=None) -> dict:
    """Category (parent) -> Function Name (nested child) — replaces the two
    previously-separate flat 'By Category' and 'By Function Name' sections in
    Expense Breakup. Category totals/percentages are category_kpis()'s own
    spend_mix, not recomputed; only the Function-Name-within-Category nesting is
    new. needs_review rows (which the app's categorize() engine always leaves with
    qb_account=None — there is no partial/inferred category to nest them under)
    are surfaced honestly in their own "Uncategorized" card rather than guessed
    into a real category or silently dropped."""
    with SessionLocal() as db:
        rows = _filtered_rows(db, property_name, entity)

    if not rows:
        return {"has_data": False, "reason": "No categorized transactions found for the current filters."}

    ck = category_kpis(property_name=property_name, entity=entity)

    cat_fn_totals: dict[str, dict[str, float]] = {}
    for r in rows:
        if r.amount >= 0:
            continue
        cat = category_of(r.qb_account)
        if not cat:
            continue
        fn = r.function_name or "Unassigned"
        cat_fn_totals.setdefault(cat, {})
        cat_fn_totals[cat][fn] = cat_fn_totals[cat].get(fn, 0.0) + (-r.amount)

    # A second, ALL-rows fetch (categorized + needs_review) scoped identically —
    # same discipline as expense_breakdown()'s needs-review KPI — since
    # _filtered_rows() deliberately excludes needs_review rows.
    with SessionLocal() as db:
        query = db.query(BankTransaction)
        if property_name and property_name != "All Properties":
            query = query.filter(BankTransaction.property_name == property_name)
        if entity and entity != "All Entities":
            query = query.filter(BankTransaction.entity_name == entity)
        needs_review_rows = [r for r in query.all() if r.status == "needs_review"]

    nr_fn_totals: dict[str, float] = {}
    for r in needs_review_rows:
        fn = r.function_name or "Blank"
        nr_fn_totals[fn] = nr_fn_totals.get(fn, 0.0) + abs(r.amount)
    needs_review_total = round(sum(nr_fn_totals.values()), 2)
    needs_review_count = len(nr_fn_totals)

    def build_function_rows(fn_totals: dict[str, float], denom: float, flagged: bool) -> list[dict]:
        ranked = sorted(fn_totals.items(), key=lambda kv: kv[1], reverse=True)
        top = ranked[:_CATEGORY_FN_ROW_LIMIT]
        rest = ranked[_CATEGORY_FN_ROW_LIMIT:]
        out = [
            {"function_name": fn, "amount": round(amt, 2), "pct_within_category": _pct(amt, denom), "flagged": flagged}
            for fn, amt in top
        ]
        if rest:
            rest_sum = round(sum(amt for _, amt in rest), 2)
            out.append({"function_name": f"Other ({len(rest)} more)", "amount": rest_sum, "pct_within_category": _pct(rest_sum, denom), "flagged": flagged, "is_other": True})
        return out

    categories = []
    for s in ck["spend_mix"]:
        cat = s["group"]
        fn_totals = cat_fn_totals.get(cat, {})
        categories.append({
            "category": cat,
            "amount": s["amount"],
            "pct_of_total_outflow": s["pct_of_total_outflow"],
            "function_name_count": len(fn_totals),
            "function_names": build_function_rows(fn_totals, s["amount"], flagged=False),
        })

    if nr_fn_totals:
        categories.append({
            "category": "Uncategorized",
            "amount": needs_review_total,
            "pct_of_total_outflow": None,
            "function_name_count": needs_review_count,
            "function_names": build_function_rows(nr_fn_totals, needs_review_total, flagged=True),
            "is_uncategorized": True,
        })

    return {
        "has_data": True,
        "kpis": {
            "categories_with_activity": len(ck["spend_mix"]),
            "largest_category": {"name": ck["spend_mix"][0]["group"], "amount": ck["spend_mix"][0]["amount"]} if ck["spend_mix"] else None,
            "largest_category_pct": ck["spend_mix"][0]["pct_of_total_outflow"] if ck["spend_mix"] else None,
            "top3_concentration_pct": round(sum((s["pct_of_total_outflow"] or 0) for s in ck["spend_mix"][:3]), 1) if ck["spend_mix"] else None,
            "needs_review_count": needs_review_count,
            "needs_review_amount": needs_review_total,
        },
        "categories": categories,
        "default_expanded_category": ck["spend_mix"][0]["group"] if ck["spend_mix"] else None,
    }


def _entity_of(name):
    return name or "Unassigned"


def breakdown_matrices(property_name=None, entity=None) -> dict:
    """Category x Entity and Category x Property matrices across ALL uploaded
    periods (not month-scoped like Trends' MoM matrices) — a standalone all-time
    breakdown view, reusing the same category-mapping logic Trends uses."""
    with SessionLocal() as db:
        rows = _filtered_rows(db, property_name, entity)

    if not rows:
        return {"has_data": False, "reason": "No categorized transactions found for the current filters."}

    def build(dimension):
        cols = sorted({_entity_of(getattr(r, dimension)) for r in rows})
        grid = {g: {c: 0.0 for c in cols} for g in ALL_GROUPS}
        for r in rows:
            sec = category_of(r.qb_account)
            if sec not in grid:
                continue
            col = _entity_of(getattr(r, dimension))
            grid[sec][col] = round(grid[sec][col] + r.amount, 2)
        row_totals = {g: round(sum(grid[g].values()), 2) for g in ALL_GROUPS}
        col_totals = {c: round(sum(grid[g][c] for g in ALL_GROUPS), 2) for c in cols}
        grand_total = round(sum(row_totals.values()), 2)
        return {
            "columns": cols,
            "rows": [{"section": g, "values": grid[g], "row_total": row_totals[g]} for g in ALL_GROUPS if row_totals[g] != 0],
            "col_totals": col_totals,
            "grand_total": grand_total,
        }

    return {
        "has_data": True,
        "matrix_entity": build("entity_name"),
        "matrix_property": build("property_name"),
    }


def ceo_overview(property_name=None, entity=None) -> dict:
    """Reuses category_kpis() and breakdown_matrices() for every $ figure that
    also appears on those screens — never a second, independently-computed path
    for the same category. Only cash_in/cash_out/net_position and the per-entity
    ranking are computed fresh here, since neither appears on Category KPIs.

    Cash In / Cash Out / Net Position use ALL rows regardless of categorization
    status — real money moved whether or not a Function Name has been mapped to a
    category yet, so a needs_review row's $ still belongs in cash flow. Every
    other figure on this screen (via category_kpis()/breakdown_matrices()) still
    correctly excludes needs_review, since those genuinely require a category."""
    with SessionLocal() as db:
        query = db.query(BankTransaction)
        if property_name and property_name != "All Properties":
            query = query.filter(BankTransaction.property_name == property_name)
        if entity and entity != "All Entities":
            query = query.filter(BankTransaction.entity_name == entity)
        all_rows_incl_excluded = query.all()

    if not all_rows_incl_excluded:
        return {"has_data": False, "reason": "No categorized transactions found for the current filters."}

    # Rows tagged excluded_from_totals (specific personal-card Bank Account No. refs)
    # are kept in the DB but must not count toward Cash In/Cash Out/Net Position or
    # any other total on this screen — see excluded_from_totals on BankTransaction.
    all_rows = [r for r in all_rows_incl_excluded if not r.excluded_from_totals]
    excluded_rows = [r for r in all_rows_incl_excluded if r.excluded_from_totals]

    ck = category_kpis(property_name=property_name, entity=entity)
    bm = breakdown_matrices(property_name=property_name, entity=entity)
    spend_by_group = {s["group"]: s for s in ck["spend_mix"]}

    cash_in = sum(r.amount for r in all_rows if r.amount >= 0)
    cash_out = sum(-r.amount for r in all_rows if r.amount < 0)
    net_position = round(cash_in - cash_out, 2)

    # Credit Card Expenses — positive-amount rows tied to the specific personal-card
    # Bank Account No. refs (excluded_from_totals). These are real expense-type
    # transactions, not income, so they're shown separately here rather than folded
    # into Cash In/Cash Out.
    credit_card_expenses = round(sum(r.amount for r in excluded_rows if r.amount > 0), 2)

    legal_professional_spend = spend_by_group.get("Legal & Professional", {}).get("amount", 0.0)

    # Card 1: Related Party Loan Net Position — the exact same $ Category KPIs
    # already computed as "related_party_loan_exposure" (Received minus Given).
    related_party_net = ck["kpis"]["related_party_loan_exposure"]

    # Card 2: Debt Service Load, as % of Cash In (per this screen's spec) — same
    # Mortgage + Credit Card Payments $ amounts Category KPIs' spend_mix already
    # computed, just a different denominator than Category KPIs' own ratio.
    debt_outflow = spend_by_group.get(_MORTGAGE, {}).get("amount", 0.0) + spend_by_group.get(_CC, {}).get("amount", 0.0)
    debt_service_load_pct_of_cash_in = _pct(debt_outflow, cash_in)

    # Card 3: Net Cash Position by Entity — every entity in scope, ranked
    # worst-first, top 5. Uses all_rows for the same reason Cash In/Out does —
    # real money moved regardless of categorization status.
    entity_positions = {}
    for r in all_rows:
        name = _entity_of(r.entity_name)
        e = entity_positions.setdefault(name, {"entity": name, "inflow": 0.0, "outflow": 0.0})
        if r.amount >= 0:
            e["inflow"] += r.amount
        else:
            e["outflow"] += -r.amount
    entity_net = [
        {"entity": e["entity"], "inflow": round(e["inflow"], 2), "outflow": round(e["outflow"], 2), "net": round(e["inflow"] - e["outflow"], 2)}
        for e in entity_positions.values()
    ]
    entity_net.sort(key=lambda x: x["net"])
    net_position_by_entity = entity_net[:5]

    # Card 4: Construction spend by property — same per-property $ figures already
    # in the Breakdown screen's Category x Property matrix, just re-ranked here.
    construction_by_property = []
    if bm.get("has_data"):
        row = next((r for r in bm["matrix_property"]["rows"] if r["section"] == _CONSTRUCTION), None)
        if row:
            # matrix values are signed net $ (construction spend is outflow, so
            # negative) — rank by outflow magnitude, not raw amt > 0, and keep
            # "Unassigned" (a real, honest gap in the source data — not noise
            # to hide) rather than filtering it out.
            construction_by_property = sorted(
                [{"property": p, "amount": round(-amt, 2)} for p, amt in row["values"].items() if amt < 0],
                key=lambda x: x["amount"], reverse=True,
            )[:5]

    # Card 5: Other / Unclassified — same spend_mix entry Category KPIs shows.
    other_unclassified = spend_by_group.get(_OTHER_UNCLASSIFIED, {"amount": 0.0, "pct_of_total_outflow": 0.0})
    other_unclassified_flag = (other_unclassified.get("pct_of_total_outflow") or 0) > 5

    # Card 6: Bank Fees — same spend_mix entry, MoM trend only if Trends has ≥2 periods.
    bank_fees_group = "Bank Transfers / Fees"
    bank_fees = spend_by_group.get(bank_fees_group, {"amount": 0.0})

    trends = trends_service.get_trends(property_name=property_name, entity=entity)
    anomalies = trends.get("anomalies", []) if not trends.get("insufficient_data") else []
    trend_status = "insufficient_data" if trends.get("insufficient_data") else "ok"
    trend_reason = trends.get("reason") if trends.get("insufficient_data") else None

    bank_fees_trend = None
    if trend_status == "ok":
        cat_card = next((c for c in trends.get("categories", []) if c["section"] == bank_fees_group), None)
        if cat_card and cat_card.get("delta_pct") is not None:
            bank_fees_trend = {"trend": cat_card["trend"], "delta_pct": cat_card["delta_pct"], "delta_abs": cat_card["delta_abs"]}

    return {
        "has_data": True,
        "cash_in": round(cash_in, 2),
        "cash_out": round(cash_out, 2),
        "credit_card_expenses": credit_card_expenses,
        "net_position": net_position,
        "transaction_count": len(all_rows),
        "personal_expense_flag_total": spend_by_group.get(PERSONAL_SECTION, {}).get("amount", 0.0),
        "legal_professional_spend": legal_professional_spend,
        "related_party_net_position": related_party_net,
        "debt_service_load_pct_of_cash_in": debt_service_load_pct_of_cash_in,
        "net_position_by_entity": net_position_by_entity,
        "construction_by_property": construction_by_property,
        "other_unclassified": other_unclassified,
        "other_unclassified_flag": other_unclassified_flag,
        "bank_fees": bank_fees,
        "bank_fees_trend": bank_fees_trend,
        "anomalies": anomalies,
        "trend_status": trend_status,
        "trend_reason": trend_reason,
        "open_ap_note": "Not available — invoice due/payment dates aren't captured yet, so Open AP and AP Overdue can't be computed.",
        "open_ar_note": "Not available — this app doesn't track AR/rent receivables separately from categorized bank inflow yet.",
        "negative_cash_report_note": "Not available — a real projection needs upcoming AP/mortgage due dates and a cash-flow forecast, neither of which this app captures yet. The Anomaly Flags panel below is the honest real-data substitute: it flags categories with unusual month-over-month movement.",
        "construction_performance_note": "Job-cost-vs-budget isn't available — project budgets, contract backlog, change orders, and retainage aren't tracked yet. Real spend by property is shown below instead.",
    }


# True-expense category groups shown as their own Operating Expenses line, taken
# as-is from category_kpis()'s group_totals (net signed $, flipped to a positive
# expense magnitude here) — never recomputed from raw rows.
_TRUE_EXPENSE_CATEGORIES = [
    _PAYROLL, _INSURANCE, "Legal & Professional", "Property Management / Real Estate Ops",
    "Rent Expense", _TAXES, "Licenses & Permits", "Utilities", "Security",
    _CONSTRUCTION, "Cleaning & Maintenance", _OTHER_UNCLASSIFIED,
]

# Individual QB Accounts within Mortgage / Bank Transfers & Fees / Loans — Given —
# the three categories that must be SPLIT rather than taken whole, per the
# explicit accounting classification in this task.
_MORTGAGE_INTEREST_ACCOUNT = "Mortgage Interest Expense"
_MORTGAGE_PAYABLE_ACCOUNT = "Mortgage Payable"
_BANK_FEE_ACCOUNTS = ["Bank Fees", "Service Fee", "Returned Check"]
_INTERNAL_TRANSFER_ACCOUNTS = [
    "Internal Transfer — BOA ...7568", "Internal Transfer — ...9518",
    "Internal Transfer — General", "Internal Transfer — Correction",
]
_LOAN_EXPENSE_FEE_ACCOUNT = "Loan Expense/Fees"
_CAR_LOAN_ACCOUNT = "Car Loan Expense"


def income_statement(property_name=None, entity=None) -> dict:
    """Real P&L, built from category_kpis()'s already-correct group totals — not
    a fourth aggregation path. The only new computation here is a QB-Account-level
    split within three categories (Mortgage, Bank Transfers/Fees, Loans — Given)
    that category_kpis() intentionally keeps whole, using the exact same row set
    (_filtered_rows()) category_kpis() itself reads from.

    READ ONLY — SELECT-only queries, same as every other function in this file."""
    with SessionLocal() as db:
        rows = _filtered_rows(db, property_name, entity)

    if not rows:
        return {"has_data": False, "reason": "No categorized transactions found for the current filters."}

    ck = category_kpis(property_name=property_name, entity=entity)
    group_totals = {g["group"]: g["amount"] for g in ck["group_totals"]}

    account_totals: dict[str, float] = {}
    for r in rows:
        account_totals[r.qb_account] = account_totals.get(r.qb_account, 0.0) + r.amount

    def acct(name: str) -> float:
        return account_totals.get(name, 0.0)

    revenue = round(group_totals.get(_REVENUE, 0.0), 2)

    expense_lines = [
        {"label": cat, "amount": round(-group_totals.get(cat, 0.0), 2)}
        for cat in _TRUE_EXPENSE_CATEGORIES
    ]

    mortgage_interest = round(-acct(_MORTGAGE_INTEREST_ACCOUNT), 2)
    mortgage_payable_principal = round(acct(_MORTGAGE_PAYABLE_ACCOUNT), 2)
    expense_lines.append({
        "label": "Mortgage Interest Expense",
        "amount": mortgage_interest,
        "note": "Only the interest portion — 'Mortgage Payable' (principal) is excluded below as a balance-sheet item, not a P&L expense.",
    })

    bank_fees = round(-sum(acct(a) for a in _BANK_FEE_ACCOUNTS), 2)
    internal_transfers = round(sum(acct(a) for a in _INTERNAL_TRANSFER_ACCOUNTS), 2)
    expense_lines.append({
        "label": "Bank Fees (excl. internal transfers)",
        "amount": bank_fees,
        "note": "Internal Transfers are excluded — cash moving between the company's own accounts is not a P&L expense.",
    })

    loan_expense_fees = round(-acct(_LOAN_EXPENSE_FEE_ACCOUNT), 2)
    expense_lines.append({
        "label": "Loan Expense/Fees",
        "amount": loan_expense_fees,
        "note": "The one real fee line inside 'Loans — Given / Expense' — the rest of that category is financing activity, shown in the Memo section below, not here.",
    })

    total_operating_expenses = round(sum(l["amount"] for l in expense_lines), 2)
    net_operating_income = round(revenue - total_operating_expenses, 2)

    loans_received = round(group_totals.get(_RECEIVED, 0.0), 2)
    loans_given_repaid = round(group_totals.get(_GIVEN, 0.0) - acct(_LOAN_EXPENSE_FEE_ACCOUNT), 2)
    net_financing_activity = round(loans_received + loans_given_repaid, 2)
    credit_card_payments = round(group_totals.get(_CC, 0.0), 2)
    personal_expense_flag = round(group_totals.get(PERSONAL_SECTION, 0.0), 2)

    car_loan_expense = round(acct(_CAR_LOAN_ACCOUNT), 2)

    return {
        "has_data": True,
        "transaction_count": len(rows),
        "revenue": {"label": "Revenue / Income", "amount": revenue},
        "total_revenue": revenue,
        "operating_expenses": expense_lines,
        "total_operating_expenses": total_operating_expenses,
        "net_operating_income": net_operating_income,
        "memo": {
            "loans_received": loans_received,
            "loans_given_repaid": loans_given_repaid,
            "net_financing_activity": net_financing_activity,
            "credit_card_payments": credit_card_payments,
            "personal_expense_flag": personal_expense_flag,
            "mortgage_payable_principal": mortgage_payable_principal,
            "internal_transfers": internal_transfers,
            "car_loan_expense": car_loan_expense,
            "car_loan_expense_note": (
                "Not automatically moved to Operating Expenses — the task spec named only "
                "'Loan Expense/Fees' explicitly as a real fee; 'Car Loan Expense' looks "
                "expense-like by name too but wasn't named, so it's left here in Memo pending "
                "your confirmation, rather than guessed either way."
            ) if car_loan_expense else None,
        },
        "not_included_in_net_income_note": "Everything in the Memo section above is excluded from Net Operating Income — it is shown for context only, never summed into the P&L total above.",
    }
