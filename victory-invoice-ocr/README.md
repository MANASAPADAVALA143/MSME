# Victory Construction Dashboard

Standalone internal dashboard. **Not part of the Gnanova Biz / EstateCFO codebase** — lives
entirely in this `victory-invoice-ocr/` folder as its own frontend + backend (folder name kept
for continuity; the app itself is now branded "Victory Construction Dashboard").

No login system. Access is controlled by:
1. A long random URL slug (`APP_URL_SLUG`) — the app is only reachable at `/app/<slug>`.
2. A shared static passcode (`APP_PASSCODE`) entered once per browser session.

## Two sections, one dashboard

- **Invoice Processing** — two ingestion paths feeding the same Review/Confirm/Export flow:
  - Upload → AWS Textract `AnalyzeExpense` OCR (confidence scoring). Original build, unchanged.
  - **Import from Excel** (`backend/app/services/invoice_import.py`) — for when a vendor/client
    supplies invoices as a spreadsheet instead of scanned documents. Standard US construction
    vendor invoice columns: Invoice Number, Vendor Name, Invoice Date, Due Date, Project Name,
    PO Number, Description, Amount, Payment Terms (not yet confirmed against Victory's real file —
    expect to adjust once they send an actual sample). Excel-imported invoices have no OCR
    confidence (nothing was extracted from an image) — shown as "📋 Manual Entry" in the UI instead
    of a confidence score, and tracked via an `Invoice.source` field (`"ocr"` | `"excel"`) rather
    than guessing. Same rate limit, same security gate, same Review/Confirm/Export as OCR invoices.
- **Bank Categorization** — Upload a bank transaction Excel/CSV → local rule-based categorization
  against a QuickBooks Chart of Accounts → Review/Confirm/Export, plus Chart of Accounts,
  Vendors & Parties, Related Party Loans, and Personal Expense Flag views.
- **Dashboard** — combined KPIs, charts, and insights computed live from both sections' real data.
- **CEO Dashboard** — a separate, self-contained executive finance view (`frontend/src/ceo/`)
  merging two client-provided mockups (real-estate-ceo-dashboard.html for visuals, Victory_AP_Bank_Combined_Dashboard.html
  for functionality). **Uses only generic placeholder data** (Entity A/B/C, Property A/B/C, Vendor A-F,
  Related Party A-G) — deliberately not wired to the real Bank Categorization/Invoice Processing data
  above, per the build spec. Every filter (Entity/Property/Period) genuinely re-filters row-level demo
  facts and recomputes every downstream KPI, table, chart, and accordion — not just a label change; see
  `frontend/src/ceo/ceoData.js`'s deterministic seeded-PRNG row generator and `ceoAggregates.js`. Ten
  sub-views (CEO Overview, Construction Overview, Rental Overview, Breakdowns, Category KPIs, Combined
  Overview, AP Dashboard, AR Dashboard, Bank Categorization, Personal Expense Flag), Chart.js bar charts,
  collapsible category-box accordions, and a scoped dark-mode toggle (`data-theme` on `.ceo-dash` only —
  doesn't affect the rest of the app). AP/AR Dashboard sections carry an explicit banner clarifying their
  figures are demo/bank-derived, not real invoice-due-date aging.

**No AI/LLM API is ever called for Bank Categorization.** Matching is 100% local keyword/mapping-table
logic in `backend/app/services/categorization.py` — no network call of any kind. Invoice Processing's
OCR is AWS Textract only (see below) — neither section calls Anthropic, Claude, GPT, or any other AI API.

## Data persistence

Set `DATABASE_URL` (see `backend/.env.example`) to run against **AWS RDS PostgreSQL** — required
before any real client data is uploaded. All tables live under a dedicated `victory` Postgres
schema (never `public`), isolated from other apps sharing the same RDS instance (e.g. EstateCFO):
no shared table names, no risk of a query crossing over. The connection requires TLS
(`sslmode=require`) — the app refuses a plaintext connection.

Leave `DATABASE_URL` unset and the app falls back to a local SQLite file
(`backend/storage/app.db`) — convenient for local dev with zero external dependencies, but
**not encrypted at rest and not acceptable for real client data.**

**Migrating existing SQLite data to Postgres**: once `DATABASE_URL` is set,
```bash
cd backend
python scripts/migrate_to_postgres.py                        # migrate + verify, reports only
python scripts/migrate_to_postgres.py --delete-source-on-success  # also removes the old SQLite file
```
The script copies every row from SQLite into the `victory` schema, then verifies each table's row
count matches exactly before doing anything destructive — it will not delete the source file (even
with the flag) if even one table's count is off, and prints exactly which table mismatched.

## Invoice Processing — what is and isn't extracted

Extracted automatically from Textract: Vendor Name, Invoice/Receipt ID, Invoice Date, Due Date,
Total, Subtotal, Payment Terms (when present), Line Items.

**Never extracted, by design — not just masked:** Bank Account Number and Tax ID/EIN. Textract's
expense taxonomy can surface these as `ACCOUNT_NUMBER` / `TAX_PAYER_ID` summary fields; the parser
in `textract.py` (`DENY_FIELD_TYPES`) discards them the instant they're read out of the raw Textract
response, before they're assigned to any variable used downstream. There is no field in the
`Invoice` record capable of holding either value.

**Manual fields, not auto-extracted:** Project Name and Payment Terms when Textract doesn't
reliably detect it — both are plain editable inputs in the Review Queue.

## Bank Categorization — data format & rules

Required columns, exactly: `Date, Bank Account No., Entity, Property, Function Name, Party Name,
Description, Amount`. Upload validates the header set and rejects anything that doesn't match.

**Multi-sheet workbooks**: if the uploaded `.xlsx` has multiple sheets (e.g. a bank reconciliation
workbook with per-account recon tabs), the app specifically reads the sheet named **"All Bank
Transactions"** — not whichever sheet happens to be active — and ignores the others. See
`_select_worksheet()` in `bank_import.py`.

**Bank Account No.**: this field is expected pre-shortened by the source data (e.g. `"BOA 0593"`)
and is displayed as-is when it matches that shape — nothing further to mask there. On upload, any
value that looks like it might actually be a full/unshortened account number (6+ consecutive
digits, or longer than the expected `BANK ####` pattern) is flagged as a data-quality warning
(`bank_account_flagged`) **and masked to last-4** (`mask_bank_account_no()` in `bank_import.py`)
before it is ever assigned to a row — the source file's claim that it's already shortened is never
trusted blindly. The raw value never reaches the database, an API response, or an export file;
verified directly against the raw SQLite/Postgres row, not just the API layer.

**Categorization**: matches Function Name first against a mapping-style rule table (Victory's
source data typically already carries a pre-set category label there); falls back to Party
Name + Description keyword matching when Function Name is blank or unrecognized. Unmatched
transactions land in "Needs Review" — never guessed. See `DEFAULT_RULES` in `categorization.py`.

**Chart of Accounts**: a numbered, sectioned QuickBooks COA (`QB_ACCOUNT_SECTIONS` in
`categorization.py`) — Revenue, Related Party Loans, Mortgage & Financing, Payroll & Overhead,
Insurance & Tax, Construction — Trades, Property Ops, Balance Sheet & Owner, ⚠ Flagged Personal,
Uncategorized. **The Related Party Loans counterparties and the Flagged Personal subcategories are
an example/starter set, not real Victory data** — tune the keyword rules once real transaction
history and actual related-party counterparties are available.

**Personal Expense Flag**: transactions matched to a "⚠ Flagged Personal" account (e.g. "Owner
Draw — Personal (Food)") are marked `is_personal` and excluded from being treated as ordinary
business expense in the dashboard framing — reclassify individually in Bank Categorization if
anything was miscategorized.

**Related Party Loans**: transactions matched to a "Loan Payable/Receivable — {Counterparty}"
account are aggregated per counterparty — positive amounts = cash received (increases what
Victory owes), negative = cash given/repaid (increases what's owed to Victory).

## Setup

### 1. Backend

```bash
cd victory-invoice-ocr/backend
python -m venv .venv
.venv\Scripts\activate          # Windows
pip install -r requirements.txt
copy .env.example .env
```

Edit `.env`:
- `AWS_REGION` — kept as `us-west-1` to match the existing RDS instance's region
- `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` — leave blank to use the standard boto3
  credential chain (IAM role on EC2/ECS); only set these for local dev or non-IAM-role hosts
- `TEXTRACT_S3_BUCKET` — required for multi-page PDFs (Invoice Processing only); apply a 48h
  lifecycle expiration rule to this bucket
- `APP_URL_SLUG` — generate a fresh one: `python -c "import uuid; print(uuid.uuid4())"`
- `APP_PASSCODE` — pick a real shared passcode before sharing the link with anyone
- `CORS_ORIGINS` — your deployed frontend origin

```bash
uvicorn app.main:app --reload
```

API runs at `http://localhost:8000`. `/docs` is intentionally disabled — the slug is the only entry point.

### 2. Frontend

```bash
cd victory-invoice-ocr/frontend
npm install
copy .env.example .env          # set VITE_API_BASE to your backend URL
npm run dev
```

App runs at `http://localhost:5173/app/<your-slug>`.

## How to test

### Invoice Processing
1. Set the AWS credentials/region and `TEXTRACT_S3_BUCKET` in `backend/.env`.
2. Open the app, go to **Invoice Processing → Upload**, drop a few real invoices.
3. Check the Processing Queue for extracted vendor + confidence, or a clear per-file error.
4. Devtools → Network → inspect the `/upload` response: confirm no `bank_account_number` /
   `tax_id` / `account_number` / `tax_payer_id` key anywhere, even for documents that show one.
5. Review Queue → fill Project/Payment Terms if blank, edit any field, Confirm.
6. Confirmed → Export: verify the 8 columns, no bank/tax columns.

### Bank Categorization
1. Go to **Bank Categorization**, upload a `.xlsx`/`.csv` with the required columns (or a
   multi-sheet workbook containing an "All Bank Transactions" sheet).
2. Confirm each row lands in Matched/Recurring/Needs Review sensibly, and that any flagged
   Bank Account No. warnings shown make sense.
3. Change a category via the QB Account dropdown on a Needs Review row — confirm it moves to
   Matched and the change is reflected on **Chart of Accounts**, **Vendors & Parties**, and
   **Export** immediately.
4. Check **Related Party Loans** and **Personal Expense Flag** reflect only transactions actually
   matched to those account types — not simulated numbers.
5. Go to **Dashboard**: confirm every KPI, chart, and insight changes when you switch the
   Entity/Property scope selector, and that the **AP Process Quality** section's five metrics are
   each labeled either real or "ILLUSTRATIVE" with a stated reason — never presented as real when
   they aren't backed by data this app captures.

## Security implementation notes

- **Bank/Tax ID exclusion (Invoice Processing, verified not assumed)**: `textract.py`'s
  `DENY_FIELD_TYPES` are checked and discarded before any field assignment happens — exercised
  directly with a synthetic Textract response containing a `TAX_PAYER_ID`/`ACCOUNT_NUMBER`; the
  parsed result contained neither key nor value.
- **No AI/LLM API for Bank Categorization (verified)**: `categorization.py`, `bank_import.py`,
  `bank_service.py`, and `bank.py` import nothing but the standard library, SQLAlchemy, and
  openpyxl — grep the backend for `anthropic|openai|claude|gpt` and only explanatory comments match.
- **Bank Account No. masking (Bank Categorization, verified not assumed)**: any value that fails
  the pre-shortened-format check is masked to last-4 (`mask_bank_account_no()`) before it's
  assigned into a row dict — verified with a real 9-digit test value against the API response, the
  exported Excel file (byte-level check of the masked characters), and the raw database row
  directly. The unmasked value never reaches any of the three.
- **Private URL**: every API route is under `/api/{slug}/...`; a wrong slug returns a generic 404
  (not a 403) — verified: the retired demo slug now 404s.
- **Passcode**: sent as `X-App-Passcode` header, checked with `hmac.compare_digest`; stored in
  `sessionStorage`, not `localStorage`. **Rotate both the slug and passcode any time either has
  been exposed anywhere** (chat transcript, ticket, screen share, committed file) — treat exposure
  as compromise, not a cosmetic concern. Current values live only in `backend/.env`, never in this
  README or `.env.example`.
- **Rate limiting**: `/invoices/upload`, `/invoices/import`, and `/bank/upload` are all limited to
  `RATE_LIMIT` (default `20/hour`) per client IP via `slowapi`.
- **File lifecycle**: invoice files are deleted immediately after Textract extraction completes
  (success or failure); a `purge_expired_files` sweep also runs on every API call as a backstop.
  Bank transaction *files* aren't retained at all past the parse step — only the structured,
  categorized rows are persisted.
- **CORS**: `CORS_ORIGINS` is never `*` — verified an arbitrary `Origin` header (a fake
  `https://evil-example.com`) gets no `Access-Control-Allow-Origin` response header and its
  preflight `OPTIONS` request is rejected with 400, while the configured origin passes normally.
  **Must be updated from the `localhost:5173` dev default to the real production frontend domain
  once deployed** — not yet done, since nothing is deployed yet.
- **HTTPS**: not yet verified — nothing is deployed yet. Render enforces HTTPS by default on both
  `*.onrender.com` subdomains and custom domains (auto-provisioned certs), but this needs an
  explicit check once the app is actually deployed, not assumed in advance.
- **AWS credentials**: never hardcoded — standard boto3 credential chain. The `victory-ocr-backend`
  IAM user is scoped to only `textract:AnalyzeExpense` and S3 on the staging bucket — confirmed it
  cannot even read RDS instance metadata (`AccessDenied` on `rds:DescribeDBInstances`), which is
  correct least-privilege behavior, not a bug.
- **Database**: see [Data persistence](#data-persistence) — RDS Postgres with TLS required and a
  dedicated `victory` schema, or local SQLite (dev only, unencrypted, not for real client data).

## S3 bucket setup (Invoice Processing, multi-page PDFs only)

```bash
aws s3api put-bucket-lifecycle-configuration \
  --bucket victory-invoice-ocr-textract-staging \
  --lifecycle-configuration '{
    "Rules": [{
      "ID": "expire-textract-staging-48h",
      "Filter": {"Prefix": "textract-staging/"},
      "Status": "Enabled",
      "Expiration": {"Days": 2}
    }]
  }'
```

## Deployment

- **Frontend**: Vercel (static Vite build) — set `VITE_API_BASE` to the deployed backend URL.
- **Backend**: Render (Python web service) — set all `.env` vars in the Render dashboard; the
  SQLite file lives on local disk, so use a persistent disk mount on Render if data needs to
  survive redeploys, not just restarts.

## Project structure

```
victory-invoice-ocr/
├── backend/
│   ├── app/
│   │   ├── core/          config, slug + passcode security dependencies
│   │   ├── db.py          SQLite (SQLAlchemy) — Invoice, BankTransaction, CategorizationRule
│   │   ├── services/
│   │   │   ├── textract.py         AWS Textract — Invoice Processing's only extraction path
│   │   │   ├── categorization.py   Bank Categorization's rule engine — local only, no AI
│   │   │   ├── bank_import.py      xlsx/csv parsing, column validation, sheet selection
│   │   │   ├── bank_service.py     bank CRUD + analytics (COA pivot, loans, personal flag, dashboard KPIs)
│   │   │   ├── bank_export.py      bank transactions → Excel
│   │   │   ├── ap_quality.py       AP Process Quality — real vs. illustrative metrics
│   │   │   ├── store.py            invoice CRUD (SQLite-backed)
│   │   │   └── excel_export.py     invoice export
│   │   ├── routers/       invoices.py, bank.py, dashboard.py
│   │   ├── limiter.py
│   │   └── main.py
│   └── storage/           app.db (SQLite) + transient upload staging (auto-purged)
└── frontend/
    └── src/
        ├── pages/
        │   ├── Dashboard.jsx          app shell — sidebar + section router
        │   ├── DashboardView.jsx      combined KPI dashboard
        │   ├── InvoiceProcessing.jsx  Upload/Review/Confirmed/Export (unchanged flow)
        │   ├── BankCategorization.jsx upload + transaction table + filters
        │   ├── ChartOfAccounts.jsx, VendorsParties.jsx, RelatedPartyLoans.jsx,
        │   │   PersonalExpenseFlag.jsx, BankExport.jsx
        │   └── ...
        ├── components/    Sidebar, ScopeBar, BarList, StatusDonut, CashTrendChart,
        │                  BankUploadZone, BankTransactionsTable, CoaPivotTable, ...
        └── App.jsx         passcode gate + slug routing
```
