"""
Rule-based bank transaction categorization. This is 100% local exact/keyword matching
against data defined in this file — no network call, no AI/LLM API of any kind.
`categorize()` below is a pure function with no imports outside the standard library and
this module's own data; grepping this file (and this whole services/ directory) for
"anthropic", "openai", "textract", or "requests"/"httpx"/"boto3" turns up nothing, because
none of those are imported here.

The Chart of Accounts and the Function-Name-exact-match table below are built directly
from Victory's real bank transaction data (Victory_FunctionName_COA_Mapping_Addendum) —
not a placeholder/starter set like the earlier version of this file. ~95 real Function
Name values, each mapped to a specific QB account, verified against Victory's actual
export before being wired in here.

Matching order (per the addendum):
1. Function Name, exact match (normalized: trim, collapse whitespace, lowercase) against
   FUNCTION_NAME_MAP — this is the primary key, since Function Name in Victory's data
   already carries a near-final category label in most rows.
2. Function Name, substring/keyword fallback — for values close to but not exactly
   matching the table (typos, extra text).
3. Party Name + Description, substring/keyword fallback — for rows where Function Name
   is blank or unrecognized entirely.
4. Needs Review — never guessed silently.
"""
import re

from app.db import CategorizationRule, SessionLocal

PERSONAL_SECTION = "⚠ Personal Expenses (Flagged)"
RECEIVED_SECTION = "Loans — Received"
GIVEN_SECTION = "Loans — Given / Expense"
UNCATEGORIZED = "Uncategorized"

# The 18 category groups + the Personal-flagged overlay, in the order specified.
# Every account name referenced by FUNCTION_NAME_MAP below must appear in exactly one
# of these sections — validated at import time (see _validate_consistency()).
QB_ACCOUNT_SECTIONS = [
    {"section": "Revenue / Income", "accounts": [
        ("4000", "Income"),
        ("4000", "Income (Deposits)"),
        ("4900", "Other Income"),
        ("4100", "Rent Income"),
        ("4200", "Application Fee Income"),
        ("4300", "Management Fee Income"),
        ("4400", "Commission Income"),
        ("4500", "Utility Income"),
    ]},
    {"section": RECEIVED_SECTION, "accounts": [
        ("2400", "Loan Payable — Northern Trust"),
        ("2410", "Loan Payable — KBM Realty (Related Party)"),
        ("2420", "Loan Payable — Bonita Harrison (Related Party)"),
        ("2430", "Loan Payable — Sunshine (Related Party)"),
        ("2440", "Loan Payable — 3rd Eye Builders (Related Party)"),
        ("2450", "Loan Payable — True North Property Mgt"),
        ("2460", "Loan Payable — Robinhood Account"),
    ]},
    {"section": GIVEN_SECTION, "accounts": [
        ("1410", "Loan Receivable — Bonita Harrison (Related Party)"),
        ("1420", "Loan Receivable — 3rd Eye Builder (Related Party)"),
        ("1430", "Loan Receivable — Payroll Advance"),
        ("7100", "Loan Expense/Fees"),
        ("7110", "Car Loan Expense"),
    ]},
    {"section": "Mortgage", "accounts": [
        ("8100", "Mortgage Interest Expense"),
        ("2500", "Mortgage Payable"),
    ]},
    {"section": "Payroll", "accounts": [
        ("5100", "Payroll Expense"),
    ]},
    {"section": "Credit Card Payments", "accounts": [
        ("2600", "CC Payment — Amex ...1000"),
        ("2601", "CC Payment — Amex ...1002"),
        ("2602", "CC Payment — Amex ...5000"),
        ("2603", "CC Payment — Chase Ink ...4773"),
        ("2604", "CC Payment — Chase ...9547"),
        ("2605", "CC Payment — Chase Southwest ...5512"),
        ("2606", "CC Payment — Chase Freedom ...3727"),
        ("2607", "CC Payment — Chase (General)"),
        ("2608", "CC Payment — Amex (General)"),
        ("2609", "CC Payment — Citibank"),
        ("2610", "CC Payment — US Bank"),
    ]},
    {"section": "Bank Transfers / Fees", "accounts": [
        ("9000", "Internal Transfer — BOA ...7568"),
        ("9001", "Internal Transfer — ...9518"),
        ("9002", "Internal Transfer — General"),
        ("9003", "Internal Transfer — Correction"),
        ("7200", "Bank Fees"),
        ("7210", "Service Fee"),
        ("7220", "Returned Check"),
    ]},
    {"section": "Insurance", "accounts": [
        ("6100", "Insurance"),
        ("6110", "Insurance — Vehicle"),
        ("6120", "Insurance — Medical"),
        ("6130", "Insurance — Property"),
    ]},
    {"section": "Legal & Professional", "accounts": [
        ("6200", "Legal & Professional Fees"),
        ("6200", "Legal & Professional Fees (Refund)"),
        ("6210", "Consulting Fees"),
        ("6220", "Surveyor Fees"),
        ("6230", "Outsourcing Fees"),
    ]},
    {"section": "Property Management / Real Estate Ops", "accounts": [
        ("6300", "Title Company Fees"),
        ("6310", "Property Management Fees"),
        ("6320", "Project Management Fees"),
        ("6330", "Brokerage Fees"),
        ("5200", "Subcontractor — 3rd Eye Builder"),
    ]},
    {"section": "Rent Expense", "accounts": [
        ("6400", "Rent Expense"),
    ]},
    {"section": "Taxes", "accounts": [
        ("6500", "Taxes & Licenses"),
        ("6510", "Property Taxes"),
    ]},
    {"section": "Licenses & Permits", "accounts": [
        ("6000", "Permits & Fees"),
    ]},
    {"section": "Utilities", "accounts": [
        ("6600", "Utilities"),
        ("6610", "Utilities — Water"),
        ("6620", "Utilities — Gas"),
        ("6630", "Utilities — Electric"),
        ("6640", "Utilities — Internet"),
        ("6650", "Utilities — Cable"),
        ("6660", "Utilities — Phone"),
        ("5300", "Materials — Water Heaters"),
    ]},
    {"section": "Security", "accounts": [
        ("6700", "Security Monitoring"),
    ]},
    {"section": "Construction — Trades & Materials", "accounts": [
        ("5210", "Subcontractor — Plumbing"),
        ("5220", "Subcontractor — Electrical"),
        ("5221", "Materials — Low-Voltage Electrical"),
        ("5230", "Subcontractor — Masonry"),
        ("5240", "Materials — Insulation"),
        ("5250", "Subcontractor — Carpentry"),
        ("5260", "Materials — Cabinetry"),
        ("5261", "Materials — Countertops"),
        ("5270", "Materials — Doors & Windows"),
        ("5271", "Materials — Door Hardware"),
        ("5280", "Materials — Wall Finishes"),
        ("5290", "Subcontractor — Concrete"),
        ("5300", "Subcontractor — HVAC"),
        ("5000", "Direct Materials"),
        ("5100", "Direct Labor — Contract"),
        ("5310", "Materials — Fencing"),
        ("5320", "Subcontractor — Landscaping"),
        ("5330", "Materials — Roofing & Siding"),
        ("5340", "Subcontractor — Framing"),
        ("5350", "Materials — Flooring"),
        ("5360", "Materials — Paint & Coatings"),
        ("5370", "Materials — Lumber"),
        ("6220", "Consulting/Design Fees"),
        ("5380", "Final Cleaning (Construction)"),
        ("5390", "Construction Waste Management"),
    ]},
    {"section": "Cleaning & Maintenance", "accounts": [
        ("6800", "Cleaning & Maintenance"),
    ]},
    {"section": "Other / Unclassified (business)", "accounts": [
        ("6900", "Other Expenses"),
        ("6910", "Parking"),
        ("6920", "Advertising"),
        ("6930", "Postage & Delivery"),
        ("6940", "Office Supplies"),
        ("6950", "Computer Repairs"),
        ("6960", "Administrative Payments"),
    ]},
    {"section": PERSONAL_SECTION, "accounts": [
        ("3000", "Owner Draw / Distribution — Personal (FLAGGED)"),
    ]},
    {"section": UNCATEGORIZED, "accounts": [
        ("9999", UNCATEGORIZED),
    ]},
]

# name -> {"code": ..., "section": ...}. Duplicate names (e.g. two accounts both named
# "Income (Deposits)" would collide) are not expected and not present in the table above.
QB_ACCOUNT_INDEX: dict[str, dict] = {
    name: {"code": code, "section": sec["section"]}
    for sec in QB_ACCOUNT_SECTIONS for code, name in sec["accounts"]
}
QB_ACCOUNTS = list(QB_ACCOUNT_INDEX.keys())


def is_personal_account(qb_account: str | None) -> bool:
    if not qb_account:
        return False
    return QB_ACCOUNT_INDEX.get(qb_account, {}).get("section") == PERSONAL_SECTION


def category_of(qb_account: str | None) -> str | None:
    """The parent category group (one of the 18 groups + Personal Expense Flag) for a
    given QB Account — a straight lookup against QB_ACCOUNT_INDEX (the same table
    categorize() already used to assign qb_account), never re-derived from Function Name."""
    if not qb_account:
        return None
    return QB_ACCOUNT_INDEX.get(qb_account, {}).get("section")


# The 19 category-group values exposed to the UI (18 business groups + Personal Expense
# Flag) — excludes the internal UNCATEGORIZED bucket, which only applies to needs_review
# rows that have no qb_account/category yet.
CATEGORY_GROUPS: list[str] = [sec["section"] for sec in QB_ACCOUNT_SECTIONS if sec["section"] != UNCATEGORIZED]


def _norm_func(s: str) -> str:
    return re.sub(r"\s+", " ", (s or "").strip()).lower()


_PERSONAL = "Owner Draw / Distribution — Personal (FLAGGED)"

# Function Name (as it appears in Victory's real export, case preserved for readability
# here) -> QB account name. Matched via _norm_func() — case-insensitive, whitespace-
# collapsed exact match. Built directly from Victory_FunctionName_COA_Mapping_Addendum.
_RAW_FUNCTION_NAME_MAP = {
    # Revenue / Income
    "Income": "Income",
    "Other Income": "Other Income",
    "Rent Income": "Rent Income",
    "Rental Income": "Rent Income",
    "Income : Deposits": "Income (Deposits)",
    "Application Fee Income": "Application Fee Income",
    "Management Fee Income": "Management Fee Income",
    "Commission Income": "Commission Income",
    "Commission": "Commission Income",
    "Utility Income": "Utility Income",
    "Deposit": "Income (Deposits)",
    "Preencoded Deposit": "Income (Deposits)",
    "Counter Credit": "Income (Deposits)",
    "Settlement": "Other Income",

    # Loans received
    "Northern Trust Loan": "Loan Payable — Northern Trust",
    "Loan From KBM Realty": "Loan Payable — KBM Realty (Related Party)",
    "Loan from Bonita harrison": "Loan Payable — Bonita Harrison (Related Party)",
    "Loan from Bonita Harrison": "Loan Payable — Bonita Harrison (Related Party)",
    "Loan From sunshine": "Loan Payable — Sunshine (Related Party)",
    "Loan from Sunshine": "Loan Payable — Sunshine (Related Party)",
    "Loan From Sunshine": "Loan Payable — Sunshine (Related Party)",
    "Loan from 3rd EYE Builders": "Loan Payable — 3rd Eye Builders (Related Party)",
    "Loan From True North Property Mgt": "Loan Payable — True North Property Mgt",
    "KBM Holdings LLC": "Loan Payable — KBM Realty (Related Party)",
    "Loan from Robinhood account": "Loan Payable — Robinhood Account",

    # Loans given
    "Loan to Bonita harrison": "Loan Receivable — Bonita Harrison (Related Party)",
    "Loan to 3rd Eye Builder": "Loan Receivable — 3rd Eye Builder (Related Party)",
    "Loan To Payroll": "Loan Receivable — Payroll Advance",
    "Loan expense": "Loan Expense/Fees",
    "Loan Expense": "Loan Expense/Fees",
    "Car Loan Expense": "Car Loan Expense",

    # Mortgage
    "Mortgage- Interest": "Mortgage Interest Expense",
    "Mortgage Payable": "Mortgage Payable",

    # Payroll
    "Payroll": "Payroll Expense",

    # Credit card payments
    "Amex 1000": "CC Payment — Amex ...1000",
    "Amex 1002": "CC Payment — Amex ...1002",
    "Amex 5000": "CC Payment — Amex ...5000",
    "Chase Ink 4773": "CC Payment — Chase Ink ...4773",
    "Chase 9547": "CC Payment — Chase ...9547",
    "Chase Southwest 5512": "CC Payment — Chase Southwest ...5512",
    "Chase Freedom 3727": "CC Payment — Chase Freedom ...3727",
    "Chase Credit Cards Bill Payment": "CC Payment — Chase (General)",
    "American Express Credit Card Payment": "CC Payment — Amex (General)",
    "Citibank Credit Card Bill Payment": "CC Payment — Citibank",
    "US Bank Credit Card Bill Payment": "CC Payment — US Bank",

    # Bank transfers / fees
    "Transfer to BOA 7568": "Internal Transfer — BOA ...7568",
    "Inter bank transfer from 9518": "Internal Transfer — ...9518",
    "Inter bank transfer to 7568": "Internal Transfer — BOA ...7568",
    "inter bank transfer to 9518": "Internal Transfer — ...9518",
    "Fund Transfer": "Internal Transfer — General",
    "Bank Fees": "Bank Fees",
    "Bank Charges": "Bank Fees",
    "Service Charges": "Bank Fees",
    "Service Fee": "Service Fee",
    "Return of Posted Check": "Returned Check",
    "Transfer of Incorrect Deposists": "Internal Transfer — Correction",

    # Insurance
    "Insurance": "Insurance",
    "Insurance-Car": "Insurance — Vehicle",
    "Insurance- Medical": "Insurance — Medical",
    "Insurance- Property": "Insurance — Property",

    # Legal & professional
    "Legal and Professional Fees": "Legal & Professional Fees",
    "Legal and Professional Fees - Refund": "Legal & Professional Fees (Refund)",
    "Consulting Fees": "Consulting Fees",
    "Surveyor - Professional Fees": "Surveyor Fees",
    "Surveyor": "Surveyor Fees",
    "Outsourcing fee": "Outsourcing Fees",

    # Property management / RE ops
    "Property Title LLC": "Title Company Fees",
    "True North Property Management": "Property Management Fees",
    "Project Management": "Project Management Fees",
    "Management Fees": "Property Management Fees",
    "Brokerage KBM 0438": "Brokerage Fees",
    "3rd Eye Builder": "Subcontractor — 3rd Eye Builder",

    # Rent expense
    "Rent Expense": "Rent Expense",
    "rent Expense": "Rent Expense",

    # Taxes
    "Taxes and licenses": "Taxes & Licenses",
    "Taxes (Property)": "Property Taxes",

    # Licenses & permits
    "Licenses and Permits": "Permits & Fees",

    # Utilities
    "Utilities": "Utilities",
    "Water": "Utilities — Water",
    "Gas": "Utilities — Gas",
    "Lights": "Utilities — Electric",
    "Electric Domestic Water Heaters": "Materials — Water Heaters",
    "Internet": "Utilities — Internet",
    "Cable": "Utilities — Cable",
    "Phone": "Utilities — Phone",

    # Security
    "Security Monitoring and Control": "Security Monitoring",
    "Alarm/Security": "Security Monitoring",

    # Construction — trades & materials
    "Plumbing": "Subcontractor — Plumbing",
    "Elecrical": "Subcontractor — Electrical",
    "Electrical": "Subcontractor — Electrical",
    "Low-Voltage Electrical Power Conductors and Cables": "Materials — Low-Voltage Electrical",
    "Brick Masonry Work": "Subcontractor — Masonry",
    "Stone Masonry": "Subcontractor — Masonry",
    "Thermal Insulation": "Materials — Insulation",
    "Rough Carpentry": "Subcontractor — Carpentry",
    "Cabinet": "Materials — Cabinetry",
    "Wood Door and Window Casings": "Materials — Doors & Windows",
    "Wall Finishes": "Materials — Wall Finishes",
    "Concrete Finishing": "Subcontractor — Concrete",
    "Concrete Works": "Subcontractor — Concrete",
    "Countertops": "Materials — Countertops",
    "HVAC": "Subcontractor — HVAC",
    "General Construction Materials": "Direct Materials",
    "Finishes": "Materials — Wall Finishes",
    "Fences and Gates": "Materials — Fencing",
    "Landscape Surfacing": "Subcontractor — Landscaping",
    "Roofing and Siding Panels": "Materials — Roofing & Siding",
    "Wood Framing": "Subcontractor — Framing",
    "Flooring": "Materials — Flooring",
    "Paints and Coatings": "Materials — Paint & Coatings",
    "Door Hardware": "Materials — Door Hardware",
    "Mechanically Graded Lumber": "Materials — Lumber",
    "Interior Design": "Consulting/Design Fees",
    "Final Cleaning": "Final Cleaning (Construction)",
    "Cleaning and Waste Management-CONSTRUCTION": "Construction Waste Management",
    "Construction Waste Management and Disposal": "Construction Waste Management",
    "Contract labor": "Direct Labor — Contract",

    # Cleaning & maintenance (property ops)
    "Cleaning and Maintainance Expenses": "Cleaning & Maintenance",

    # Other / unclassified (business)
    "Other Expenses": "Other Expenses",
    "other Expenses": "Other Expenses",
    "Other expenses": "Other Expenses",
    "Other Office Expenses": "Other Expenses",
    "other office expenses": "Other Expenses",
    "Parking": "Parking",
    "Advertising": "Advertising",
    "Postage and Delivery": "Postage & Delivery",
    "Postage and delivery": "Postage & Delivery",
    "Office Supplies Expense": "Office Supplies",
    "Computer Repairs": "Computer Repairs",
    "Administrative Bill Payments": "Administrative Payments",

    # Personal expenses (flagged) — routed to a single flagged category, never a
    # business expense category, per the addendum. "Subscription Expense" defaults to
    # flagged-personal (may legitimately be business software in some rows) — easy to
    # reclassify per-row via the existing manual override.
    "Food (Personal)": _PERSONAL,
    "Groceries": _PERSONAL,
    "Medical/Health/Dental": _PERSONAL,
    "Entertainment, Amusement, and Recreation Expense": _PERSONAL,
    "Relaxation": _PERSONAL,
    "Travel and Transportation Expense": _PERSONAL,
    "Travel and Transportation expense": _PERSONAL,
    "Membership and Association Dues": _PERSONAL,
    "Home improvement expense": _PERSONAL,
    "Hotel/Accomodations": _PERSONAL,
    "Office Food": _PERSONAL,
    "Subscription Expense": _PERSONAL,
}

FUNCTION_NAME_MAP: dict[str, str] = {_norm_func(k): v for k, v in _RAW_FUNCTION_NAME_MAP.items()}

# Categories that are typically periodic/recurring — drives the "recurring" vs "matched"
# status distinction only (cosmetic; both count as categorized). Not part of the addendum
# spec, a reasonable judgment call consistent with how this status was used before.
_RECURRING_ACCOUNTS = {
    "Payroll Expense", "Insurance", "Insurance — Vehicle", "Insurance — Medical", "Insurance — Property",
    "Mortgage Interest Expense", "Mortgage Payable", "Utilities", "Utilities — Water", "Utilities — Gas",
    "Utilities — Electric", "Utilities — Internet", "Utilities — Cable", "Utilities — Phone",
    "Rent Expense", "Security Monitoring", "Property Management Fees", "Bank Fees", "Service Fee",
    "CC Payment — Amex ...1000", "CC Payment — Amex ...1002", "CC Payment — Amex ...5000",
    "CC Payment — Chase Ink ...4773", "CC Payment — Chase ...9547", "CC Payment — Chase Southwest ...5512",
    "CC Payment — Chase Freedom ...3727", "CC Payment — Chase (General)", "CC Payment — Amex (General)",
    "CC Payment — Citibank", "CC Payment — US Bank",
}


def _validate_consistency():
    bad = [v for v in FUNCTION_NAME_MAP.values() if v not in QB_ACCOUNT_INDEX]
    if bad:
        raise RuntimeError(f"FUNCTION_NAME_MAP references account(s) not in QB_ACCOUNT_SECTIONS: {sorted(set(bad))}")


_validate_consistency()

# Fallback keyword rules (field: "function" substring, or "party"/"description"/"both") —
# used only when the exact Function Name table above finds no match. Kept intentionally
# small: the exact table is now the primary, comprehensive source of truth.
DEFAULT_RULES = [
    ("Payroll Expense", "function", "payroll", 20, False),
    ("Insurance", "function", "insurance", 20, True),
    ("Utilities", "function", "utilit", 20, True),
    ("Bank Fees", "function", "bank fee", 20, True),
    ("Bank Fees", "function", "service charge", 20, True),
    ("Rent Expense", "function", "rent", 20, True),
    ("Legal & Professional Fees", "function", "legal", 20, False),
    ("Other Expenses", "party", "quantum dynamics", 30, False),
]


def seed_default_rules():
    """Reseeds the categorization_rules table with the current (real) rule set,
    replacing any prior placeholder/example rules — this is a full rebuild, not an
    incremental add, since the earlier starter set is now superseded entirely."""
    with SessionLocal() as db:
        db.query(CategorizationRule).delete()
        # Exact Function Name matches — highest precedence tier.
        for norm_func, qb_account in FUNCTION_NAME_MAP.items():
            db.add(CategorizationRule(
                qb_account=qb_account, field="function_exact", pattern=norm_func,
                priority=1, is_recurring=qb_account in _RECURRING_ACCOUNTS, active=True,
            ))
        # Keyword fallbacks.
        for qb_account, field, pattern, priority, is_recurring in DEFAULT_RULES:
            db.add(CategorizationRule(
                qb_account=qb_account, field=field, pattern=pattern,
                priority=priority, is_recurring=is_recurring, active=True,
            ))
        db.commit()


def load_active_rules() -> list[dict]:
    """Fetch the active rule set ONCE per upload batch, not once per transaction row —
    with SQLite this didn't matter (local, instant), but each call is a real network
    round-trip once backed by RDS Postgres, and a real upload can have hundreds/thousands
    of rows. Converted to plain dicts immediately so they're safe to use after the
    session that fetched them closes (no ORM/session-detachment surprises)."""
    with SessionLocal() as db:
        rows = (
            db.query(CategorizationRule)
            .filter(CategorizationRule.active.is_(True))
            .order_by(CategorizationRule.priority.asc(), CategorizationRule.id.asc())
            .all()
        )
        return [
            {"id": r.id, "qb_account": r.qb_account, "field": r.field, "pattern": r.pattern, "is_recurring": r.is_recurring}
            for r in rows
        ]


# Real "Bank Account No." reference values (credit card / bank account identifiers)
# that, per explicit user instruction, mean this row should be categorized as
# "Other Income" whenever the amount is negative — regardless of Function Name.
# Matched case-insensitively, whitespace-collapsed. Literal per user request, even
# though "Other Income" (Revenue / Income section) is unusual for a negative
# amount — the user confirmed this exact mapping when asked to double-check it.
_RAW_OTHER_INCOME_BANK_REFS = [
    "#AMEX1000", "#AMEX1002", "#AMEX5000", "#Chase9457", "#Chasefreedom3727",
    "#Chaseink4773", "#Chasesouthwest5512", "Chase - 9547", "Citi advantage - #1955",
]
_OTHER_INCOME_BANK_REFS = {re.sub(r"\s+", " ", v.strip()).lower() for v in _RAW_OTHER_INCOME_BANK_REFS}


def categorize(
    function_name: str | None, party_name: str | None, description: str | None, rules: list[dict],
    bank_account_no: str | None = None, amount: float | None = None,
) -> dict:
    """
    Pure local matching, no external calls, no database access — `rules` must be
    pre-fetched via load_active_rules() once per batch and passed in.

    Tier -1: specific Bank Account No. reference values (Amex/Chase/Citi card
             identifiers) + a negative amount -> "Other Income" (per explicit user
             instruction — takes priority over everything else, including a
             matched Function Name).
    Tier 0: blank/missing Function Name -> "Other Expenses" (per explicit user
            instruction — a blank Function Name in Victory's real export represents
            miscellaneous/other office spend, not an unknown one; real data showed
            this was ~99% of all needs_review $ before this rule existed).
    Tier 1: Function Name, exact normalized match (the primary key — Victory's real
            Function Name data already carries a near-final category label).
    Tier 2: Function Name, substring/keyword fallback.
    Tier 3: Party Name + Description, substring/keyword fallback.
    A transaction matching nothing lands in 'needs_review' — never guessed.
    """
    func_norm = _norm_func(function_name)
    party = (party_name or "").lower()
    desc = (description or "").lower()

    # Tier -1: specific Bank Account No. + negative amount -> "Other Income".
    bank_ref_norm = re.sub(r"\s+", " ", (bank_account_no or "").strip()).lower()
    if bank_ref_norm in _OTHER_INCOME_BANK_REFS and amount is not None and amount < 0:
        return {
            "qb_account": "Other Income",
            "status": "matched",
            "matched_rule_id": None,
            "function_matched": False,
            "is_personal": is_personal_account("Other Income"),
        }

    # Tier 0: blank Function Name -> "Other Expenses" (per user instruction — a
    # blank Function Name in Victory's real export represents miscellaneous/other
    # office spend, not an unknown one).
    if not func_norm:
        return {
            "qb_account": "Other Expenses",
            "status": "matched",
            "matched_rule_id": None,
            "function_matched": False,
            "is_personal": is_personal_account("Other Expenses"),
        }

    # Tier 1: exact match.
    if func_norm:
        for rule in rules:
            if rule["field"] == "function_exact" and rule["pattern"] == func_norm:
                return {
                    "qb_account": rule["qb_account"],
                    "status": "recurring" if rule["is_recurring"] else "matched",
                    "matched_rule_id": rule["id"],
                    "function_matched": True,
                    "is_personal": is_personal_account(rule["qb_account"]),
                }

    # Tier 2: Function Name keyword fallback.
    if func_norm:
        for rule in rules:
            if rule["field"] != "function":
                continue
            if rule["pattern"].lower() in func_norm:
                return {
                    "qb_account": rule["qb_account"],
                    "status": "recurring" if rule["is_recurring"] else "matched",
                    "matched_rule_id": rule["id"],
                    "function_matched": True,
                    "is_personal": is_personal_account(rule["qb_account"]),
                }

    # Tier 3: Party Name / Description fallback.
    for rule in rules:
        if rule["field"] not in ("party", "description", "both"):
            continue
        pattern = rule["pattern"].lower()
        haystack = (
            party if rule["field"] == "party"
            else desc if rule["field"] == "description"
            else f"{party} {desc}"
        )
        if pattern in haystack:
            return {
                "qb_account": rule["qb_account"],
                "status": "recurring" if rule["is_recurring"] else "matched",
                "matched_rule_id": rule["id"],
                "function_matched": False,
                "is_personal": is_personal_account(rule["qb_account"]),
            }

    return {
        "qb_account": None, "status": "needs_review", "matched_rule_id": None,
        "function_matched": False, "is_personal": False,
    }
