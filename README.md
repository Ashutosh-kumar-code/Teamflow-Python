# TeamFlow

Project management SaaS (a simplified Jira/Trello): organizations, teams, projects,
tasks, comments, activity history, analytics and email notifications.

**Stack:** React + TypeScript · FastAPI · SQLAlchemy · Pydantic · PostgreSQL ·
JWT + Argon2 · Celery + Redis · Pytest

## Run locally (no Docker, no PostgreSQL, no Redis)

Uses SQLite, and runs background jobs inside the API process. Emails are printed to the API log.

Terminal 1 (backend), PowerShell:

```powershell
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements-dev.txt
alembic upgrade head
uvicorn app.main:app --reload
```

Terminal 2 (frontend):

```powershell
cd frontend
npm install
npm run dev
```

Open http://localhost:5173. API docs are at http://localhost:8000/docs.

## Run the full stack with Docker

PostgreSQL, Redis, a Celery worker and a test mail inbox.

```powershell
copy .env.example .env     # then set JWT_SECRET in .env
docker compose up --build
```

| What | Where |
|---|---|
| App | http://localhost:8080 |
| API docs | http://localhost:8000/docs |
| Sent emails (Mailpit) | http://localhost:8025 |

To send real email, set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`
and `SMTP_STARTTLS=true` in `.env`.

## Deploy on Vercel

`vercel.json` defines two [services](https://vercel.com/docs/services) (Beta) on one domain:
`/api/*` goes to the FastAPI backend, everything else to the React app.

1. Push this folder to GitHub and import it in Vercel. Keep the Root Directory
   at the folder that contains `vercel.json`.
2. Add these environment variables:

   | Name | Value |
   |---|---|
   | `ENVIRONMENT` | `production` |
   | `DATABASE_URL` | PostgreSQL connection string (use the pooled one on Neon) |
   | `JWT_SECRET` | `python -c "import secrets; print(secrets.token_urlsafe(48))"` |
   | `FRONTEND_URL` | your site address, used in email links |
   | `CELERY_EAGER` | `true` (there is no Celery worker on Vercel) |
   | `SMTP_*`, `MAIL_FROM` | only to send real email |

3. Create the tables once, from your computer, against the same database:
   `cd backend` then `alembic upgrade head`. Repeat after adding a migration.
4. Deploy, then check `/api/health`, sign up, and refresh the page on `/login`.

## Tests

```powershell
cd backend
pytest
```

Tests use in-memory SQLite. To run them on PostgreSQL, set `TEST_DATABASE_URL`
to a **throwaway** database: its tables are dropped.

## Roles

| Action | Admin | Manager | Member |
|---|:-:|:-:|:-:|
| View org, projects, tasks, dashboard | yes | yes | yes |
| Comment | yes | yes | yes |
| Create tasks | yes | yes | yes (assign to self only) |
| Edit tasks | any | any | created by or assigned to them |
| Delete tasks | any | any | created by them |
| Manage teams and projects | yes | yes | no |
| Add, remove, change members | yes | no | no (can leave) |
| Delete organization (API only) | yes | no | no |

Whoever creates an organization is its admin. Members are added by the email of an
already registered user. An organization always keeps at least one admin.

## Layout

```
backend/
  app/
    main.py          app and router wiring
    models.py        database tables
    schemas.py       request/response validation
    deps.py          authentication, role checks, pagination
    security.py      Argon2 and JWT
    tasks.py         Celery email job
    routers/         auth, organizations, teams, projects, tasks, analytics
  alembic/           database migrations
  tests/
frontend/src/        pages/, components/, api.ts, auth.tsx
```

After changing `models.py`: `alembic revision --autogenerate -m "what changed"`,
review the file, then `alembic upgrade head`.

## Not included (do these before real production use)

- Rate limiting on login and registration
- Email verification and password reset
- Revoking refresh tokens (logout only forgets them in the browser; they expire after 7 days)
- Tokens are kept in `localStorage`; HttpOnly cookies are safer against XSS
- HTTPS (put a TLS proxy in front)
