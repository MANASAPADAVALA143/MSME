"""
Rule-based bank transaction categorization. This is 100% local keyword/substring
matching against the database's CategorizationRule table — no network call, no
AI/LLM API of any kind. `categorize()` below is a pure function with no imports
outside the standard library and this module's own data; grepping this file (and
this whole services/ directory) for "anthropic", "openai", "textract", or
"requests"/"httpx"/"boto3" turns up nothing, because none of those are imported here.

Matching order: Function Name is checked first against a mapping-style rule table
(Victory's source data typically already carries a pre-set category label in this
column), falling back to Party Name + Description keyword matching when the
Function Name is blank or unrecognized. A transaction that matches nothing lands
in 'needs_review' rather than being silently guessed.
"""
from app.db import CategorizationRule, SessionLocal

PERSONAL_SECTION = "⚠ Flagged Personal"
RELATED_PARTY_SECTION = "Related Party Loans"
UNCATEGORIZED = "Uncategorized"

# Numbered, sectioned QuickBooks Chart of Accounts. Construction-specific accounts
# come from the original text spec; the section structure, Related Party Loans, and
# Flagged Personal accounts come from the approved mockup. The exact account list
# (esp. Related Party Loans counterparties and the Flagged Personal subcategories)
# is a STARTER/EXAMPLE set, not real Victory data — tune once real transaction
# history and actual related-party counterparties are available.
QB_ACCOUNT_SECTIONS = [
    {"section": "Revenue", "accounts": [
        ("4000", "Contract Revenue"),
        ("4100", "Change Order Revenue"),
        ("4900", "Other Income"),
    ]},
    {"section": RELATED_PARTY_SECTION, "accounts": [
        # EXAMPLE counterparties — replace with Victory's actual related parties.
        ("2410", "Loan Payable — Example Partner LLC"),
        ("2420", "Loan Payable — Example Holdings LLC"),
        ("1410", "Loan Receivable — Example Partner LLC"),
    ]},
    {"section": "Mortgage & Financing", "accounts": [
        ("8100", "Interest Expense"),
        ("2500", "Mortgage/Loan Payment"),
        ("2600", "Credit Card Payment"),
    ]},
    {"section": "Payroll & Overhead", "accounts": [
        ("5100", "Direct Labor"),
        ("6200", "G&A Overhead"),
        ("6210", "Legal & Professional Fees"),
        ("7200", "Bank Fees"),
    ]},
    {"section": "Insurance & Tax", "accounts": [
        ("6100", "Insurance"),
        ("6500", "Permits & Fees"),
        ("6510", "Taxes & Licenses"),
    ]},
    {"section": "Construction — Trades", "accounts": [
        ("5210", "Subcontractor Costs"),
        ("5000", "Direct Materials"),
        ("5300", "Equipment Rental"),
    ]},
    {"section": "Property Ops", "accounts": [
        ("6600", "Utilities"),
        ("6800", "Repairs & Maintenance"),
    ]},
    {"section": "Balance Sheet & Owner", "accounts": [
        ("2000", "Accounts Payable"),
        ("1200", "Accounts Receivable"),
        ("2100", "Retainage Payable/Receivable"),
        ("3000", "Owner Draw/Distribution"),
    ]},
    {"section": PERSONAL_SECTION, "accounts": [
        # EXAMPLE personal-expense subcategories — tune keyword coverage against
        # Victory's real Function Name values once available.
        ("3900", "Owner Draw — Personal (Food)"),
        ("3901", "Owner Draw — Personal (Medical)"),
        ("3902", "Owner Draw — Personal (Travel)"),
        ("3903", "Owner Draw — Personal (Entertainment)"),
        ("3904", "Owner Draw — Personal (Other)"),
    ]},
    {"section": UNCATEGORIZED, "accounts": [
        ("9999", UNCATEGORIZED),
    ]},
]

# name -> {"code": ..., "section": ...}
QB_ACCOUNT_INDEX: dict[str, dict] = {
    name: {"code": code, "section": sec["section"]}
    for sec in QB_ACCOUNT_SECTIONS for code, name in sec["accounts"]
}
QB_ACCOUNTS = list(QB_ACCOUNT_INDEX.keys())


def is_personal_account(qb_account: str | None) -> bool:
    if not qb_account:
        return False
    return QB_ACCOUNT_INDEX.get(qb_account, {}).get("section") == PERSONAL_SECTION


# Seed rules: (qb_account, field, pattern, priority, is_recurring)
# field: "function" checks Function Name (primary key — mapping-table style, tried
# first), "party"/"description"/"both" check Party Name / Description / either
# (fallback, keyword-style). Lower priority number is tried first within its field
# group. This is a reasonable starting set — intended to be reviewed/tuned against
# Victory's real transaction data (see Needs Review queue) rather than treated as final.
DEFAULT_RULES = [
    # --- Function Name mapping (primary) ---
    ("Contract Revenue", "function", "contract revenue", 5, False),
    ("Contract Revenue", "function", "rent income", 5, False),
    ("Change Order Revenue", "function", "change order", 5, False),
    ("Other Income", "function", "application fee income", 5, False),
    ("Other Income", "function", "management fee income", 5, False),
    ("Other Income", "function", "commission income", 5, False),
    ("Direct Labor", "function", "payroll", 5, False),
    ("Subcontractor Costs", "function", "subcontractor", 5, False),
    ("Direct Materials", "function", "materials", 5, False),
    ("Equipment Rental", "function", "equipment rental", 5, True),
    ("Insurance", "function", "insurance", 5, True),
    ("Permits & Fees", "function", "permit", 5, False),
    ("Taxes & Licenses", "function", "taxes", 5, False),
    ("Utilities", "function", "utilities", 5, True),
    ("Repairs & Maintenance", "function", "maintenance", 5, False),
    ("Repairs & Maintenance", "function", "repair", 5, False),
    ("G&A Overhead", "function", "overhead", 5, False),
    ("Legal & Professional Fees", "function", "legal", 5, False),
    ("Legal & Professional Fees", "function", "consulting", 5, False),
    ("Bank Fees", "function", "bank fee", 5, True),
    ("Interest Expense", "function", "mortgage interest", 5, True),
    ("Mortgage/Loan Payment", "function", "mortgage", 5, True),
    ("Credit Card Payment", "function", "credit card", 5, True),
    ("Retainage Payable/Receivable", "function", "retainage", 5, False),
    ("Owner Draw/Distribution", "function", "owner draw", 5, False),

    # Flagged Personal — Function Name values (EXAMPLE set)
    ("Owner Draw — Personal (Food)", "function", "food (personal)", 4, False),
    ("Owner Draw — Personal (Food)", "function", "groceries", 4, False),
    ("Owner Draw — Personal (Food)", "function", "office food", 4, False),
    ("Owner Draw — Personal (Medical)", "function", "medical", 4, False),
    ("Owner Draw — Personal (Medical)", "function", "dental", 4, False),
    ("Owner Draw — Personal (Travel)", "function", "travel", 4, False),
    ("Owner Draw — Personal (Travel)", "function", "hotel", 4, False),
    ("Owner Draw — Personal (Travel)", "function", "accommodations", 4, False),
    ("Owner Draw — Personal (Entertainment)", "function", "entertainment", 4, False),
    ("Owner Draw — Personal (Entertainment)", "function", "relaxation", 4, False),
    ("Owner Draw — Personal (Other)", "function", "home improvement", 4, False),
    ("Owner Draw — Personal (Other)", "function", "membership", 4, False),

    # --- Party / Description fallback (keyword) ---
    ("Change Order Revenue", "description", "change order", 9, False),
    ("Change Order Revenue", "description", "co #", 9, False),
    ("Contract Revenue", "description", "progress billing", 10, False),
    ("Contract Revenue", "description", "draw request", 10, False),
    ("Contract Revenue", "description", "contract payment", 10, False),
    ("Contract Revenue", "description", "client payment", 10, False),

    ("Direct Materials", "both", "lumber", 20, False),
    ("Direct Materials", "both", "concrete", 20, False),
    ("Direct Materials", "both", "steel", 20, False),
    ("Direct Materials", "both", "rebar", 20, False),
    ("Direct Materials", "both", "drywall", 20, False),
    ("Direct Materials", "both", "roofing supply", 20, False),
    ("Direct Materials", "both", "building materials", 20, False),
    ("Direct Materials", "both", "hardware store", 20, False),
    ("Direct Materials", "both", "home depot", 20, False),
    ("Direct Materials", "both", "lowe's", 20, False),
    ("Direct Materials", "both", "supply co", 20, False),
    ("Direct Materials", "both", "electrical supply", 20, False),
    ("Direct Materials", "both", "plumbing supply", 20, False),

    ("Direct Labor", "both", "payroll", 20, False),
    ("Direct Labor", "both", "crew wages", 20, False),
    ("Direct Labor", "both", "labor payment", 20, False),
    ("Direct Labor", "both", "field labor", 20, False),

    ("Subcontractor Costs", "both", "subcontractor", 20, False),
    ("Subcontractor Costs", "both", "sub llc", 20, False),
    ("Subcontractor Costs", "both", "electrical sub", 20, False),
    ("Subcontractor Costs", "both", "plumbing sub", 20, False),
    ("Subcontractor Costs", "both", "hvac sub", 20, False),
    ("Subcontractor Costs", "both", "framing crew", 20, False),
    ("Subcontractor Costs", "both", "drywall crew", 20, False),
    ("Subcontractor Costs", "both", "painting llc", 20, False),
    ("Subcontractor Costs", "both", "roofing llc", 20, False),
    ("Subcontractor Costs", "both", "contractors llc", 20, False),

    ("Equipment Rental", "both", "equipment rental", 30, True),
    ("Equipment Rental", "both", "rental co", 30, True),
    ("Equipment Rental", "both", "united rentals", 30, True),
    ("Equipment Rental", "both", "sunbelt rentals", 30, True),
    ("Equipment Rental", "both", "crane rental", 30, True),
    ("Equipment Rental", "both", "scaffold", 30, True),

    ("Permits & Fees", "both", "permit", 30, False),
    ("Permits & Fees", "both", "county recorder", 30, False),
    ("Permits & Fees", "both", "city of ", 30, False),
    ("Permits & Fees", "both", "building department", 30, False),
    ("Permits & Fees", "both", "inspection fee", 30, False),

    ("Insurance", "both", "insurance", 30, True),
    ("Insurance", "both", "surety bond", 30, True),
    ("Insurance", "both", "liability coverage", 30, True),

    ("Utilities", "both", "electric co", 30, True),
    ("Utilities", "both", "power company", 30, True),
    ("Utilities", "both", "gas company", 30, True),
    ("Utilities", "both", "water dept", 30, True),
    ("Utilities", "both", "water district", 30, True),
    ("Utilities", "both", "utility", 30, True),
    ("Utilities", "both", "waste management", 30, True),

    ("Repairs & Maintenance", "both", "repair", 30, False),
    ("Repairs & Maintenance", "both", "maintenance", 30, False),
    ("Repairs & Maintenance", "both", "hvac service", 30, False),
    ("Repairs & Maintenance", "both", "vehicle service", 30, False),

    ("G&A Overhead", "both", "office supplies", 40, False),
    ("G&A Overhead", "both", "office rent", 40, True),
    ("G&A Overhead", "both", "software subscription", 40, True),
    ("Legal & Professional Fees", "both", "accounting fee", 40, False),
    ("Legal & Professional Fees", "both", "legal fee", 40, False),
    ("G&A Overhead", "both", "telecom", 40, True),
    ("G&A Overhead", "both", "internet service", 40, True),
    ("Bank Fees", "both", "payroll processing fee", 40, True),
    ("Bank Fees", "both", "bank fee", 40, True),

    ("Interest Expense", "both", "interest charge", 40, True),
    ("Interest Expense", "both", "loan interest", 40, True),
    ("Interest Expense", "both", "finance charge", 40, True),

    ("Mortgage/Loan Payment", "both", "mortgage", 40, True),
    ("Mortgage/Loan Payment", "both", "loan payment", 40, True),
    ("Mortgage/Loan Payment", "both", "construction loan", 40, True),
    ("Credit Card Payment", "both", "credit card payment", 40, True),
    ("Credit Card Payment", "both", "amex", 40, True),
    ("Credit Card Payment", "both", "chase card", 40, True),

    ("Owner Draw/Distribution", "both", "owner draw", 40, False),
    ("Owner Draw/Distribution", "both", "distribution", 40, False),
    ("Owner Draw/Distribution", "both", "member draw", 40, False),

    ("Retainage Payable/Receivable", "both", "retainage", 40, False),
    ("Retainage Payable/Receivable", "both", "retention held", 40, False),

    # EXAMPLE related-party loan counterparties — replace with Victory's real ones.
    ("Loan Payable — Example Partner LLC", "party", "example partner llc", 15, False),
    ("Loan Receivable — Example Partner LLC", "description", "loan to example partner", 14, False),
    ("Loan Payable — Example Holdings LLC", "party", "example holdings llc", 15, False),

    ("Accounts Receivable", "description", "customer payment", 50, False),
    ("Accounts Receivable", "description", "deposit received", 50, False),
    ("Accounts Payable", "description", "invoice payment", 50, False),
    ("Accounts Payable", "description", "bill payment", 50, False),
]


def seed_default_rules():
    with SessionLocal() as db:
        if db.query(CategorizationRule).count() > 0:
            return
        for qb_account, field, pattern, priority, is_recurring in DEFAULT_RULES:
            db.add(CategorizationRule(
                qb_account=qb_account, field=field, pattern=pattern,
                priority=priority, is_recurring=is_recurring, active=True,
            ))
        db.commit()


def categorize(function_name: str | None, party_name: str | None, description: str | None) -> dict:
    """
    Pure local matching, no external calls. Function Name is checked first
    (mapping-table style) against 'function' rules; if nothing matches there,
    falls back to 'party'/'description'/'both' keyword rules. A transaction that
    matches nothing lands in 'needs_review' rather than being silently guessed.
    """
    func = (function_name or "").lower()
    party = (party_name or "").lower()
    desc = (description or "").lower()

    with SessionLocal() as db:
        rules = (
            db.query(CategorizationRule)
            .filter(CategorizationRule.active.is_(True))
            .order_by(CategorizationRule.priority.asc(), CategorizationRule.id.asc())
            .all()
        )

        function_matched = False
        if func:
            for rule in rules:
                if rule.field != "function":
                    continue
                if rule.pattern.lower() in func:
                    function_matched = True
                    return {
                        "qb_account": rule.qb_account,
                        "status": "recurring" if rule.is_recurring else "matched",
                        "matched_rule_id": rule.id,
                        "function_matched": True,
                        "is_personal": is_personal_account(rule.qb_account),
                    }

        for rule in rules:
            if rule.field == "function":
                continue
            pattern = rule.pattern.lower()
            haystack = (
                party if rule.field == "party"
                else desc if rule.field == "description"
                else f"{party} {desc}"
            )
            if pattern in haystack:
                return {
                    "qb_account": rule.qb_account,
                    "status": "recurring" if rule.is_recurring else "matched",
                    "matched_rule_id": rule.id,
                    "function_matched": function_matched,
                    "is_personal": is_personal_account(rule.qb_account),
                }

    return {
        "qb_account": None, "status": "needs_review", "matched_rule_id": None,
        "function_matched": False, "is_personal": False,
    }
