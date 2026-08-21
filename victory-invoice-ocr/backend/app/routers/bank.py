from fastapi import APIRouter, Depends, HTTPException, Request, UploadFile
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from app.core.config import settings
from app.core.security import verify_passcode, verify_slug
from app.limiter import limiter
from app.services import bank_service
from app.services.bank_export import generate_bank_excel
from app.services.bank_import import ImportError_, parse_bank_file
from app.services.categorization import CATEGORY_GROUPS, QB_ACCOUNTS

router = APIRouter(
    prefix="/api/{slug}/bank",
    dependencies=[Depends(verify_slug), Depends(verify_passcode)],
)


@router.post("/upload")
@limiter.limit(settings.rate_limit)
async def upload_bank_file(request: Request, slug: str, file: UploadFile):
    raw = await file.read()
    if len(raw) > settings.max_file_size_mb * 1024 * 1024:
        raise HTTPException(status_code=400, detail=f"File exceeds the {settings.max_file_size_mb}MB size limit.")
    try:
        rows, warnings, excluded_count = parse_bank_file(raw, file.filename or "")
    except ImportError_ as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    result = bank_service.import_transactions(rows) if rows else {
        "batch_id": None, "inserted": 0, "matched": 0, "needs_review": 0, "bank_account_flagged_count": 0,
    }
    result["warnings"] = warnings
    result["excluded_count"] = excluded_count
    return result


@router.get("/transactions")
def get_transactions(
    slug: str, property: str | None = None, entity: str | None = None,
    status: str | None = None, category: str | None = None, q: str | None = None,
):
    return bank_service.list_transactions(property_name=property, entity=entity, status=status, category=category, q=q)


class TransactionUpdate(BaseModel):
    qb_account: str


@router.patch("/transactions/{txn_id}")
def patch_transaction(slug: str, txn_id: str, update: TransactionUpdate):
    if update.qb_account not in QB_ACCOUNTS:
        raise HTTPException(status_code=400, detail=f"qb_account must be one of: {', '.join(QB_ACCOUNTS)}")
    row = bank_service.update_transaction(txn_id, update.qb_account)
    if row is None:
        raise HTTPException(status_code=404, detail="Transaction not found")
    return row


@router.get("/entities")
def get_entities(slug: str):
    return bank_service.distinct_values("entity")


@router.get("/properties")
def get_properties(slug: str):
    return bank_service.distinct_values("property")


@router.get("/accounts")
def get_accounts(slug: str):
    return QB_ACCOUNTS


@router.get("/categories")
def get_categories(slug: str):
    return CATEGORY_GROUPS


@router.get("/coa")
def get_coa(slug: str, property: str | None = None, entity: str | None = None):
    return bank_service.coa_summary(property_name=property, entity=entity)


@router.get("/coa/pivot")
def get_coa_pivot(slug: str, property: str | None = None, entity: str | None = None):
    return bank_service.coa_pivot(property_name=property, entity=entity)


@router.get("/vendors")
def get_vendors(slug: str, property: str | None = None, entity: str | None = None):
    return bank_service.vendor_summary(property_name=property, entity=entity)


@router.get("/related-party-loans")
def get_related_party_loans(slug: str, property: str | None = None, entity: str | None = None):
    return bank_service.related_party_loans(property_name=property, entity=entity)


@router.get("/personal-expenses")
def get_personal_expenses(slug: str, property: str | None = None, entity: str | None = None):
    return bank_service.personal_expense_summary(property_name=property, entity=entity)


@router.get("/export")
def export_bank_excel(
    slug: str, property: str | None = None, entity: str | None = None,
    status: str | None = None, category: str | None = None,
):
    transactions = bank_service.list_transactions(property_name=property, entity=entity, status=status, category=category)
    if not transactions:
        raise HTTPException(status_code=400, detail="No transactions match the current filters to export.")
    content = generate_bank_excel(transactions)
    return StreamingResponse(
        iter([content]),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": "attachment; filename=victory-bank-transactions-export.xlsx"},
    )
