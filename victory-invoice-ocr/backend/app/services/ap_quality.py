"""
AP Process Quality metrics. Each metric is labeled `illustrative: False` only if
it is computed from data this app actually captures. Everything else is returned
as a fixed illustrative placeholder with an explanation of what data is missing
to make it real — never presented as a genuine measurement.

Currently the only metric backed by real data is Error Corrections/Cycle, computed
from `Invoice.edit_count` (see db.py / store.py), which is incremented on every
field edit made in the Review Queue before an invoice is confirmed.
"""
from app.services.store import store

ILLUSTRATIVE_VALUES = {
    "invoice_accuracy_rate": 94.2,
    "receipt_match_rate": 87.5,
    "contract_verification_compliance": 91.0,
    "on_time_payment_rate": 88.0,
}


def compute_ap_process_quality() -> dict:
    invoices = [i for i in store.all() if i.status in ("confirmed", "review")]
    n = len(invoices)
    avg_edits = round(sum(i.edit_count for i in invoices) / n, 2) if n else 0.0

    return {
        "invoice_accuracy_rate": {
            "label": "Invoice Accuracy Rate",
            "value": ILLUSTRATIVE_VALUES["invoice_accuracy_rate"],
            "illustrative": True,
            "note": "Would require comparing extracted values against a verified ground truth for each invoice — not captured by this app.",
        },
        "receipt_match_rate": {
            "label": "Receipt Match Rate",
            "value": ILLUSTRATIVE_VALUES["receipt_match_rate"],
            "illustrative": True,
            "note": "No receipt upload/matching exists in this app — nothing to match an invoice against.",
        },
        "contract_verification_compliance": {
            "label": "Contract Verification Compliance",
            "value": ILLUSTRATIVE_VALUES["contract_verification_compliance"],
            "illustrative": True,
            "note": "No PO or contract reference data is captured on invoices.",
        },
        "on_time_payment_rate": {
            "label": "On-Time Payment Rate",
            "value": ILLUSTRATIVE_VALUES["on_time_payment_rate"],
            "illustrative": True,
            "note": "Due Date is captured, but this app never records an actual payment date — nothing to compare Due Date against.",
        },
        "error_corrections_per_cycle": {
            "label": "Error Corrections / Cycle",
            "value": avg_edits,
            "illustrative": False,
            "note": f"Real data: average number of field edits made in Review before Confirm, across {n} invoice(s).",
        },
    }
