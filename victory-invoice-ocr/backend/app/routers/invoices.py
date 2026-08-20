import os

from fastapi import APIRouter, Depends, HTTPException, Request, UploadFile
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from app.core.config import settings
from app.core.security import verify_passcode, verify_slug
from app.limiter import limiter
from app.services import file_storage
from app.services.excel_export import build_export_rows, generate_excel
from app.services.invoice_import import ImportError_, parse_invoice_file
from app.services.textract import ExtractionError, extract_invoice_fields
from app.services.store import store

router = APIRouter(
    prefix="/api/{slug}",
    dependencies=[Depends(verify_slug), Depends(verify_passcode)],
)

EXT_BY_CONTENT_TYPE = {
    "application/pdf": ".pdf",
    "image/jpeg": ".jpg",
    "image/jpg": ".jpg",
    "image/png": ".png",
}


def _housekeeping():
    store.purge_expired()
    file_storage.purge_expired_files(settings.file_expiry_hours)


@router.get("/invoices")
def list_invoices(slug: str):
    _housekeeping()
    return [inv.to_public_dict() for inv in store.all()]


@router.post("/upload")
@limiter.limit(settings.rate_limit)
async def upload_invoices(request: Request, slug: str, files: list[UploadFile]):
    _housekeeping()
    results = []

    for file in files:
        content_type = (file.content_type or "").lower()
        raw = await file.read()

        if content_type not in settings.allowed_content_types:
            results.append({
                "filename": file.filename,
                "status": "failed",
                "error": f"Unsupported file type ({content_type or 'unknown'}). Only PDF, JPG, and PNG are accepted.",
            })
            continue

        if len(raw) > settings.max_file_size_mb * 1024 * 1024:
            results.append({
                "filename": file.filename,
                "status": "failed",
                "error": f"File exceeds the {settings.max_file_size_mb}MB size limit.",
            })
            continue

        inv = store.add(filename=file.filename or "invoice")
        temp_path = file_storage.save_temp(raw, EXT_BY_CONTENT_TYPE.get(content_type, ""))

        try:
            fields = extract_invoice_fields(raw, content_type)
            store.update(
                inv.id,
                status="review",
                **fields,
            )
        except ExtractionError as exc:
            store.update(inv.id, status="failed", error=str(exc))
        finally:
            # Original file is deleted the moment extraction finishes (success or failure) —
            # only the structured fields Textract returned (minus any denied bank/tax field)
            # persist in memory afterward.
            file_storage.delete_file(temp_path)
            del raw

        results.append(store.get(inv.id).to_public_dict())

    return results


@router.post("/invoices/import")
@limiter.limit(settings.rate_limit)
async def import_invoices(request: Request, slug: str, file: UploadFile):
    _housekeeping()
    raw = await file.read()
    if len(raw) > settings.max_file_size_mb * 1024 * 1024:
        raise HTTPException(status_code=400, detail=f"File exceeds the {settings.max_file_size_mb}MB size limit.")
    try:
        rows = parse_invoice_file(raw, file.filename or "")
    except ImportError_ as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    results = []
    for row in rows:
        inv = store.create(
            filename=file.filename or "invoice-import",
            status="review",
            source="excel",
            **row,
        )
        results.append(inv.to_public_dict())
    return {"inserted": len(results), "invoices": results}


class InvoiceUpdate(BaseModel):
    invoice_number: str | None = None
    vendor_name: str | None = None
    invoice_date: str | None = None
    due_date: str | None = None
    project_name: str | None = None
    po_number: str | None = None
    description: str | None = None
    total_amount: float | None = None
    payment_terms: str | None = None


@router.patch("/invoices/{invoice_id}")
def update_invoice(slug: str, invoice_id: str, update: InvoiceUpdate):
    inv = store.get(invoice_id)
    if inv is None:
        raise HTTPException(status_code=404, detail="Invoice not found")
    if inv.status == "confirmed":
        raise HTTPException(status_code=400, detail="Confirmed invoices cannot be edited")
    fields = {k: v for k, v in update.model_dump().items() if v is not None}
    if fields:
        # Real signal for AP Process Quality's Error Corrections/Cycle — see ap_quality.py.
        fields["edit_count"] = inv.edit_count + 1
    store.update(invoice_id, **fields)
    return store.get(invoice_id).to_public_dict()


@router.post("/invoices/{invoice_id}/confirm")
def confirm_invoice(slug: str, invoice_id: str):
    inv = store.get(invoice_id)
    if inv is None:
        raise HTTPException(status_code=404, detail="Invoice not found")
    if inv.status not in ("review",):
        raise HTTPException(status_code=400, detail="Only invoices in review can be confirmed")
    store.update(invoice_id, status="confirmed")
    return store.get(invoice_id).to_public_dict()


@router.get("/export/preview")
def export_preview(slug: str):
    _housekeeping()
    return build_export_rows(store.all())


@router.get("/export")
def export_excel(slug: str):
    _housekeeping()
    confirmed = [inv for inv in store.all() if inv.status == "confirmed"]
    if not confirmed:
        raise HTTPException(status_code=400, detail="No confirmed invoices to export")
    content = generate_excel(confirmed)
    return StreamingResponse(
        iter([content]),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": "attachment; filename=victory-invoices-export.xlsx"},
    )
