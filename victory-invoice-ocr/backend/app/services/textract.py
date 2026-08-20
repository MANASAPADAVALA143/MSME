"""
AWS Textract AnalyzeExpense integration. This is the ONLY OCR/extraction backend used in
this app — invoice content is never sent to Anthropic, Claude, or any other AI/LLM API.

Field exclusion (hard requirement, not a masking rule): Textract's expense field taxonomy
can surface TAX_PAYER_ID (EIN) and ACCOUNT_NUMBER (bank account) as SummaryFields. DENY_FIELD_TYPES
below is checked FIRST, before any other mapping logic runs, so a denied field type is
discarded at the moment it's read out of the Textract response and never reaches a variable,
a downstream function, the in-memory store, or an API response. See parse_expense_document().
"""
import io
import logging
import time
import uuid

import boto3

from app.core.config import settings

logger = logging.getLogger("victory_ocr")

# Fields we must never surface, even if Textract detects them on the document.
# Checked before SUMMARY_FIELD_MAP so a hit here short-circuits before any assignment happens.
DENY_FIELD_TYPES = {"TAX_PAYER_ID", "ACCOUNT_NUMBER", "IBAN", "SWIFT_CODE", "BANK_NAME", "BANK_ACCOUNT_NUMBER"}

SUMMARY_FIELD_MAP = {
    "VENDOR_NAME": "vendor_name",
    "INVOICE_RECEIPT_ID": "invoice_number",
    "INVOICE_RECEIPT_DATE": "invoice_date",
    "DUE_DATE": "due_date",
    "TOTAL": "total_amount",
    "SUBTOTAL": "subtotal_amount",
    "PAYMENT_TERMS": "payment_terms",
}
NUMERIC_FIELDS = {"total_amount", "subtotal_amount"}

LINE_ITEM_FIELD_MAP = {
    "ITEM": "description",
    "QUANTITY": "quantity",
    "UNIT_PRICE": "unit_price",
    "PRICE": "amount",
}
LINE_ITEM_NUMERIC = {"quantity", "unit_price", "amount"}

CORE_FIELDS = ("vendor_name", "invoice_number", "total_amount", "invoice_date")


class ExtractionError(Exception):
    pass


def _client(service: str):
    kwargs = {"region_name": settings.aws_region}
    if settings.aws_access_key_id and settings.aws_secret_access_key:
        kwargs["aws_access_key_id"] = settings.aws_access_key_id
        kwargs["aws_secret_access_key"] = settings.aws_secret_access_key
    return boto3.client(service, **kwargs)


def _to_number(text: str):
    if not text:
        return None
    cleaned = text.replace("$", "").replace(",", "").strip()
    try:
        return float(cleaned)
    except ValueError:
        return None


def parse_expense_document(expense_doc: dict) -> dict:
    """
    Parses a single Textract ExpenseDocument. Discards TAX_PAYER_ID / ACCOUNT_NUMBER (and
    other DENY_FIELD_TYPES) the instant they're encountered — before they're ever assigned
    to `fields` or `confidences`, so they cannot leak into the return value.
    """
    fields: dict = {}
    confidences: dict = {}

    for sf in expense_doc.get("SummaryFields", []):
        type_text = (sf.get("Type") or {}).get("Text")
        if not type_text or type_text in DENY_FIELD_TYPES:
            continue  # hard exclusion — never read into `fields`
        mapped = SUMMARY_FIELD_MAP.get(type_text)
        if not mapped:
            continue
        value_detection = sf.get("ValueDetection") or {}
        raw_value = value_detection.get("Text")
        confidence = (value_detection.get("Confidence") or 0.0) / 100.0
        if mapped in fields and confidences.get(mapped, 0) >= confidence:
            continue  # keep the higher-confidence duplicate if Textract returns more than one
        fields[mapped] = _to_number(raw_value) if mapped in NUMERIC_FIELDS else raw_value
        confidences[mapped] = confidence

    line_items = []
    for group in expense_doc.get("LineItemGroups", []):
        for li in group.get("LineItems", []):
            item = {}
            for lf in li.get("LineItemExpenseFields", []):
                type_text = (lf.get("Type") or {}).get("Text")
                if not type_text or type_text in DENY_FIELD_TYPES:
                    continue
                mapped = LINE_ITEM_FIELD_MAP.get(type_text)
                if not mapped:
                    continue
                raw_value = (lf.get("ValueDetection") or {}).get("Text")
                item[mapped] = _to_number(raw_value) if mapped in LINE_ITEM_NUMERIC else raw_value
            if item:
                line_items.append(item)

    # Overall confidence = lowest confidence among the core fields; a core field that
    # wasn't found at all is conservatively treated as 0 confidence.
    core_confidences = [confidences.get(f, 0.0) for f in CORE_FIELDS]
    confidence = min(core_confidences) if core_confidences else 0.0
    if confidence > 0.85:
        confidence_level = "high"
    elif confidence > 0.65:
        confidence_level = "medium"
    else:
        confidence_level = "low"

    return {
        "vendor_name": fields.get("vendor_name"),
        "invoice_number": fields.get("invoice_number"),
        "invoice_date": fields.get("invoice_date"),
        "due_date": fields.get("due_date"),
        "total_amount": fields.get("total_amount"),
        "subtotal_amount": fields.get("subtotal_amount"),
        "payment_terms": fields.get("payment_terms"),
        "line_items": line_items,
        "confidence": confidence,
        "confidence_level": confidence_level,
        "field_confidences": confidences,
    }


def _analyze_sync(file_bytes: bytes) -> dict:
    client = _client("textract")
    try:
        response = client.analyze_expense(Document={"Bytes": file_bytes})
    except Exception as exc:  # botocore.exceptions.ClientError et al.
        logger.exception("Textract analyze_expense failed")
        raise ExtractionError(f"Textract error: {exc}") from exc

    docs = response.get("ExpenseDocuments") or []
    if not docs:
        raise ExtractionError("Textract could not identify an expense document in this file")
    return parse_expense_document(docs[0])


def _analyze_async_via_s3(file_bytes: bytes) -> dict:
    if not settings.textract_s3_bucket:
        raise ExtractionError("TEXTRACT_S3_BUCKET is not configured — required for multi-page PDF extraction")

    s3 = _client("s3")
    textract = _client("textract")
    key = f"textract-staging/{uuid.uuid4()}.pdf"

    try:
        s3.upload_fileobj(io.BytesIO(file_bytes), settings.textract_s3_bucket, key)
        start = textract.start_expense_analysis(
            DocumentLocation={"S3Object": {"Bucket": settings.textract_s3_bucket, "Name": key}}
        )
        job_id = start["JobId"]

        deadline = time.time() + settings.textract_poll_timeout_seconds
        status = "IN_PROGRESS"
        result = None
        while time.time() < deadline:
            result = textract.get_expense_analysis(JobId=job_id)
            status = result.get("JobStatus")
            if status in ("SUCCEEDED", "FAILED", "PARTIAL_SUCCESS"):
                break
            time.sleep(settings.textract_poll_interval_seconds)

        if status != "SUCCEEDED":
            raise ExtractionError(f"Textract async job did not succeed (status={status})")

        docs = result.get("ExpenseDocuments") or []
        if not docs:
            raise ExtractionError("Textract could not identify an expense document in this file")
        return parse_expense_document(docs[0])
    except ExtractionError:
        raise
    except Exception as exc:
        logger.exception("Textract async expense analysis failed")
        raise ExtractionError(f"Textract error: {exc}") from exc
    finally:
        # Staging object is only ever needed for the duration of the job; delete it
        # immediately rather than relying solely on the bucket's 48h lifecycle policy.
        try:
            s3.delete_object(Bucket=settings.textract_s3_bucket, Key=key)
        except Exception:
            logger.warning("Failed to delete Textract S3 staging object %s", key)


def _pdf_page_count(file_bytes: bytes) -> int:
    from pypdf import PdfReader

    try:
        reader = PdfReader(io.BytesIO(file_bytes))
        return len(reader.pages)
    except Exception as exc:
        raise ExtractionError(f"Could not read PDF: {exc}") from exc


def extract_invoice_fields(file_bytes: bytes, content_type: str) -> dict:
    if content_type in ("image/jpeg", "image/jpg", "image/png"):
        return _analyze_sync(file_bytes)

    if content_type == "application/pdf":
        pages = _pdf_page_count(file_bytes)
        if pages <= 1:
            return _analyze_sync(file_bytes)
        return _analyze_async_via_s3(file_bytes)

    raise ExtractionError(f"Unsupported content type: {content_type}")
