# ApprovaFlow AI

**ApprovaFlow AI** is an AI-powered workflow and business automation platform for intelligent invoice risk scoring, automated routing, and role-based approval governance.

Every submitted invoice is evaluated in real time by an AI risk agent, assigned a risk score (`0–100`) and confidence metric, and automatically routed across **Employee**, **Manager**, and **Admin** queues with a full immutable audit trail.

---

## Key Features

- **AI Risk & Routing Engine (`backend/agent.py`)**
  - Evaluates multi-factor risk signals: invoice amount exposure, payment method risk (`wire`, `crypto`, `gift_card`, etc.), missing vendor tax IDs, historical vendor averages, 30-day duplicate detection, urgency/date anomalies, and high-scrutiny categories/keywords.
  - Supports optional OpenAI-compatible LLM refinement (`OPENAI_API_KEY`) blended with deterministic policy guardrails (`60%` rule engine / `40%` LLM).
  - **Automated Triage:**
    - **Low Risk (`< 35.0`):** Auto-approved immediately (`approved`)
    - **Medium Risk (`35.0 – 69.9`):** Routed to Manager approval queue (`pending_manager`)
    - **High Risk (`>= 70.0`):** Escalated to Admin compliance queue (`escalated_admin`)

- **Role-Based Access Control (RBAC)**
  - **Employee:** Submit invoices, view personal submissions and metrics, and inspect AI explanations and audit trails.
  - **Manager:** View organization invoices and approve/reject `pending_manager` items (enforcing separation-of-duties so managers cannot approve their own invoices or override Admin escalations).
  - **Admin:** Full visibility, escalation override approvals, and user role management (`GET /users`, `PATCH /users/{user_id}/role`).

- **SaaS Analytics & Operations Dashboard (`frontend/`)**
  - **Overview:** KPI cards (Total, Approved, Pending, Escalated), latest AI decision spotlight, and recent invoices.
  - **Invoices:** Searchable and filterable ledger (`status`, `risk_level`, `vendor_name`) with interactive invoice submission and detail inspection modals.
  - **AI Agent:** Dedicated view displaying AI recommended action, risk score gauge, confidence score, summary, and detected risk factors.
  - **Approvals:** Queue management with inline review comments and Approve/Reject controls.
  - **Analytics:** Interactive Recharts visualizations (Category Spend Bar Chart, Risk Distribution Donut, Daily Volume Area Chart, and Workflow Status Pie Chart).
  - **Users & Settings:** Admin role governance, backend `/health` connectivity check, and policy tier reference.

---

## Tech Stack

- **Backend:** FastAPI, SQLAlchemy, SQLite, Pydantic, JWT (`python-jose`), `passlib` (`bcrypt`)
- **Frontend:** React, Vite, CSS, Lucide React, Recharts

---

## API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/health` | Service health check |
| `POST` | `/auth/register` | Register an Employee, Manager, or Admin user |
| `POST` | `/auth/login` | Authenticate with JSON credentials and receive JWT |
| `POST` | `/auth/token` | OAuth2 password-flow token endpoint |
| `GET` | `/auth/me` | Get current authenticated user profile |
| `GET` | `/users` | List all users (Admin only) |
| `PATCH` | `/users/{user_id}/role` | Update a user's role (Admin only) |
| `POST` | `/invoices` | Submit an invoice for AI risk analysis & routing |
| `GET` | `/invoices` | List role-scoped invoices with optional filters |
| `GET` | `/invoices/stats/summary` | Get role-scoped workflow summary metrics |
| `GET` | `/invoices/{invoice_id}` | Retrieve full invoice details & activity log |
| `GET` | `/invoices/{invoice_id}/history` | Retrieve chronological audit trail |
| `POST` | `/invoices/{invoice_id}/decision` | Approve or reject an invoice (Manager/Admin) |

---

## Getting Started

### 1. Run the FastAPI Backend
```powershell
cd backend
.\venv\Scripts\uvicorn.exe main:app --reload --host 127.0.0.1 --port 8000
```

### 2. Run the React Frontend
```powershell
cd frontend
npm install
npm run dev
```

Open the local Vite URL in your browser and register an account (Employee, Manager, or Admin) to begin submitting and reviewing invoices.
