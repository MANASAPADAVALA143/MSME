# Gnanova Biz

A Vyapar-alternative MSME business management SaaS with AI automation (WhatsApp campaigns, VAPI voice agent, GST-ready billing) for Indian shops, distributors, wholesalers, clinics, and restaurants.

## Tech stack

- **Frontend:** React 18 + Vite, Tailwind CSS, React Router, Recharts, React Hook Form, Axios, jsPDF
- **Backend:** FastAPI, SQLAlchemy, PostgreSQL, Pydantic v2, JWT auth
- **Integrations:** Twilio WhatsApp, VAPI voice agent, n8n webhooks (all optional/no-op until configured)

## Quick start

### Backend

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate        # Windows
pip install -r requirements.txt
copy .env.example .env        # edit DATABASE_URL etc.
python -m app.seed_data       # creates tables + demo data
uvicorn app.main:app --reload
```

API runs at `http://localhost:8000` (docs at `/docs`).

Demo logins created by the seeder:
- `owner@abhishekpaints.com` / `demo1234` (Paints Wholesale tenant)
- `owner@godavariorganic.com` / `demo1234` (Organic Food tenant)

### Frontend

```bash
cd frontend
npm install
copy .env.example .env
npm run dev
```

App runs at `http://localhost:5173`.

### Or with Docker

```bash
docker-compose up --build
```

## Project structure

```
gnanova-biz/
├── backend/    FastAPI app, models, routers, services, alembic migrations
├── frontend/   React + Vite app
└── docker-compose.yml
```

## Notes

- All financial/GST calculations are deterministic Python (`backend/app/services/gst.py`) — no LLM involved.
- WhatsApp and VAPI services (`backend/app/services/`) no-op gracefully when credentials aren't set, so the app is fully usable in demo mode without real API keys.
- PDF invoices are generated client-side with jsPDF (`frontend/src/components/InvoicePDF.jsx`); no server-side PDF rendering.
- Industry type (Settings → Business Profile) adapts labels: Dealers (paints), Patients (clinic), etc. — see the industry adaptation notes in the original build spec.
