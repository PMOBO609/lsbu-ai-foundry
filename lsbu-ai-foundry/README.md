# LSBU AI Foundry – Project Management System

A web system for the AI Foundry "digital front door". University staff submit AI, automation and digital improvement ideas. Foundry engineers assess them, the Digital Project Manager approves or rejects them, approved work is tracked as projects, and the benefits delivered are measured and reported.

Built for the CSI_6_ICT CW2 group project. **All names, departments and figures in the demo data are fictional.** No real LSBU staff data, logos or credentials are used.

| Team member | Role |
|---|---|
| Muhtasib Lian | Technical Lead & UI/UX |
| Muzahidur Rashid Sadath | Scrum Master |
| Abir Sezan | Requirements / Client Liaison |
| Mahfuzur Rahman | Planning & Risk |
| Sayed Ahmed Mustafa | Presentation & Evidence |
| Fahmeda Akther Ema | Stakeholder Engagement |

---

## 1. Technology

| Layer | Choice |
|---|---|
| Frontend | React 18, React Router, Vite, Tailwind CSS v4, Recharts, lucide-react icons |
| Backend | Node.js (20.19 or newer), Express, REST API, Zod validation |
| Database | PostgreSQL, accessed through Prisma ORM 7 (parameterised queries) |
| Auth | bcrypt password hashing, JWT bearer tokens, role-based access control |
| Tests | Vitest + Supertest, 30 API test cases run against a real PostgreSQL database |
| Hosting | Any Node host. Instructions below use Render (app) + Neon (database), both free |

### Architecture

```
Browser (React SPA)
   │  fetch /api/...  (JSON, Authorization: Bearer <token>)
   ▼
Express API  ── auth middleware (JWT + role check) ── Zod validation
   │
   ▼
Prisma ORM ──► PostgreSQL (11 tables)
```

In production a single Node process serves both the API (`/api/*`) and the built React files, so there is one URL and no CORS setup.

### Folder structure

```
lsbu-ai-foundry/
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma          database models
│   │   ├── migrations/            SQL migration that creates the 11 tables
│   │   └── seed.js                fictional demo data
│   ├── prisma.config.ts           tells Prisma where the schema and DATABASE_URL are
│   ├── src/
│   │   ├── app.js                 Express app, security headers, error handling
│   │   ├── server.js              starts the server
│   │   ├── db.js                  Prisma client
│   │   ├── middleware/auth.js     login tokens and role checks
│   │   ├── lib/                   errors, validation, audit log, notifications
│   │   └── routes/                auth, users, departments, opportunities,
│   │                              projects, benefits, notifications, reports
│   ├── tests/api.test.js          TC-01 … TC-30
│   └── .env.example
├── frontend/
│   └── src/
│       ├── pages/                 one file per screen
│       ├── components/            layout, sidebar, shared UI
│       └── lib/                   API client, auth context, formatting
├── shared/constants.js            statuses, categories and the scoring formula (used by both sides)
├── render.yaml                    one-click Render deployment
└── docker-compose.yml             optional local PostgreSQL
```

### Database tables

`users`, `departments`, `opportunities`, `opportunity_assessments`, `projects`, `project_tasks`, `project_milestones`, `project_updates`, `benefits`, `notifications`, `activity_logs`.

---

## 2. Roles

| Role | Can do |
|---|---|
| **Staff / Requester** | Register, sign in, submit opportunities, edit while Submitted or Awaiting Information, track own requests, reply to information requests, receive notifications |
| **AI Foundry Engineer** | Everything above for all opportunities, plus record assessments (feasibility, score, technical notes), update projects they are assigned to, tasks, milestones, progress updates and benefits |
| **Digital Project Manager / Admin** | Everything, plus approve / reject / request info / put on hold, assign people, manage any project, delete benefits, export CSV reports, manage users and roles, view the audit log |

Role checks are done on the server for every request, so hiding a button in the UI is never the only protection.

### Assessment scoring

Five criteria are scored 1–5:

| Criterion | Weight | Direction |
|---|---|---|
| Strategic alignment | 30% | higher is better |
| Expected benefit | 25% | higher is better |
| Speed to value | 20% | higher is better |
| Technical complexity | 15% | **reversed** – lower complexity scores higher |
| Resource requirements | 10% | **reversed** – fewer resources scores higher |

`score = Σ ((adjusted − 1) / 4) × weight`, giving 0–100. 70+ is High priority, 45–69 Medium, below 45 Low.
The score supports a decision; it never approves anything automatically. Only an admin can approve, and only after at least one assessment exists.

---

## 3. Run it on your own computer

### What you need
- Node.js **20.19 or newer** (`node -v`)
- A PostgreSQL database. Pick one:
  - **Neon** (easiest, free): sign up at neon.tech, create a project, copy the connection string.
  - **Docker**: `docker compose up -d` in this folder starts Postgres on port 5432.
  - A local PostgreSQL install.

### Steps

```bash
# 1. Install packages
cd backend  && npm install
cd ../frontend && npm install
cd ..

# 2. Create the backend environment file
cp backend/.env.example backend/.env
```

Edit `backend/.env`:

```
DATABASE_URL="postgresql://USER:PASSWORD@HOST:5432/DATABASE?sslmode=require"
JWT_SECRET="paste a long random string here"
```

Generate a secret with:
`node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`

If you used the Docker database, the URL is
`postgresql://foundry:foundry_local@localhost:5432/ai_foundry`

```bash
# 3. Create the tables
cd backend
npx prisma migrate deploy

# 4. Add the fictional demo data
npm run db:seed

# 5. Start the API (port 4000)
npm run dev
```

In a second terminal:

```bash
cd frontend
npm run dev        # opens on http://localhost:5173 and forwards /api to port 4000
```

### Demo accounts

All demo accounts use the password **`Password1!`** (fictional test accounts only; change or remove them before any real use).

| Email | Role |
|---|---|
| muzahidur@aifoundry.test | Digital Project Manager / Admin |
| mahfuzur@aifoundry.test | Admin |
| muhtasib@aifoundry.test | AI Foundry Engineer |
| sayed@aifoundry.test | AI Foundry Engineer |
| abir@aifoundry.test | Staff / Requester |
| fahmeda@aifoundry.test | Staff / Requester |
| peter.lane@aifoundry.test | Deactivated account (sign-in is refused) |

To wipe the database and reload the demo data: `npm run db:reset-demo` (in `backend`).

### Run the tests

The tests empty and refill the database they're given, so point them at a **separate** test database:

```bash
cd backend
TEST_DATABASE_URL="postgresql://.../ai_foundry_test" npm test
```

Covers: scoring formula, login and lockout, registration rules, role restrictions, the full submit → assess → approve → project → benefit workflow, status rules, notifications, reports, CSV export and an SQL-injection attempt.

### Production build locally

```bash
cd frontend && npm run build      # creates frontend/dist
cd ../backend && npm start        # serves the API and the built site on http://localhost:4000
```


### Prototype build (no server or database needed)

```bash
cd frontend
npm run build:prototype     # creates frontend/dist-prototype
```

This builds the same React app with an in-browser copy of the API rules (`frontend/src/demo/demoServer.js`) and the demo data from `seed.json`. It can be opened from any static host, and changes are saved in the browser's localStorage. The normal `npm run build` never includes this code.

---

## 4. Deploy to the internet (Render + Neon, free)

1. **Database** – create a free project on [Neon](https://neon.tech). Copy the connection string (it ends in `?sslmode=require`).
2. **Code** – push this folder to a GitHub repository. Check that `backend/.env` is *not* pushed (`.gitignore` already excludes it).
3. **Render** – on [render.com](https://render.com) choose **New → Blueprint**, pick the repository. Render reads `render.yaml`.
4. When asked, paste the Neon string into **DATABASE_URL**. `JWT_SECRET` is generated automatically.
5. Deploy. On every start the service runs the migration, adds demo data only if the database is empty, and starts the server. The site appears at `https://<name>.onrender.com`.

Without the Blueprint, create a **Web Service** by hand with:

| Setting | Value |
|---|---|
| Build command | `cd frontend && npm install --include=dev && npm run build && cd ../backend && npm install --include=dev` |
| Start command | `cd backend && npx prisma migrate deploy && node prisma/seed.js && node src/server.js` |
| Environment | `DATABASE_URL`, `JWT_SECRET`, `NODE_VERSION=22` |

Free Render services sleep after 15 minutes without traffic; the first visit afterwards takes about a minute to wake up.

The same build and start commands work on Railway, Azure App Service, Heroku-style hosts or a VM.

---

## 5. Security measures

- Passwords hashed with bcrypt (cost 12); never returned by the API.
- JWT tokens signed with a secret from environment variables; inactive users are rejected on every request.
- Role-based access control on every route on the server.
- All input validated on the server with Zod; frontend validation is only for convenience.
- Prisma uses parameterised queries, so user input never builds SQL strings (tested in TC-30).
- Helmet security headers; login lockout after repeated failed attempts.
- CSV export guards against spreadsheet formula injection.
- Every important change is written to `activity_logs` (who, what, when).
- No secrets or database credentials in the source or the frontend; `.env` is git-ignored.

---

## 6. Troubleshooting

| Problem | Fix |
|---|---|
| `JWT_SECRET is not set` | Create `backend/.env` from `.env.example`. |
| `Can't reach database server` | Check `DATABASE_URL`. Neon needs `?sslmode=require`. |
| `relation "users" does not exist` | Run `npx prisma migrate deploy` in `backend`. |
| Login says invalid details | Run `npm run db:seed`; password is `Password1!`. |
| Frontend shows network errors in dev | Make sure the API is running on port 4000. |
| Render build fails on `vite: not found` | Keep `--include=dev` in the build command. |
| `@prisma/client did not initialize` | Run `npm install` in `backend` again (it runs `prisma generate`). |
