# UR-CST Student Housing Platform

A web app that helps University of Rwanda, College of Science and Technology (UR-CST) students find accommodation near campus in Kigali. Students search, filter, save, compare and contact landlords. Landlords publish and manage listings. Administrators review listings, handle reports and support messages, and manage users and platform settings.

Human-Centered Design (HCD) university project by NKURUNZIZA Evariste.

## What it is built with
| Part | Folder | Technology |
|---|---|---|
| Website | `apps/web` | React 18, TypeScript, Vite, Tailwind CSS v4, Mapbox GL |
| API | `apps/api` | Node.js 22, Express, Prisma, PostgreSQL 16 |
| Shared rules | `packages/shared` | zod schemas and types used by both |

---

## Run it on your computer

### 1. Install these first (one time)
- **Node.js 22**: https://nodejs.org (version 22.12 or newer, not 23). Check with `node -v`.
- **Git**: https://git-scm.com
- **Docker Desktop**: https://www.docker.com/products/docker-desktop. It runs the PostgreSQL database. Open it and wait until it says it is running.

### 2. Get the code and install the packages
```bash
git clone <repository-url> ur-cst-housing
cd ur-cst-housing
npm install
```

### 3. Create the settings files
Copy each example file and keep the copy next to it. Never commit the copies: they hold your private keys.

| Copy this | To this |
|---|---|
| `.env.example` | `.env` |
| `apps/api/.env.example` | `apps/api/.env` |
| `apps/web/.env.example` | `apps/web/.env` |

macOS / Linux / Git Bash:
```bash
cp .env.example .env
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env
```
Windows PowerShell:
```powershell
Copy-Item .env.example .env
Copy-Item apps/api/.env.example apps/api/.env
Copy-Item apps/web/.env.example apps/web/.env
```

Then open `apps/api/.env` and replace `JWT_SECRET` with at least 32 random characters. One way to make them:
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```
Everything else works with the example values. The optional extras (maps, Google sign-in, real email) are in step 7.

### 4. Start the database
```bash
docker compose up -d db
```
It runs on port **5433**, so it does not clash with a PostgreSQL already installed on port 5432.

### 5. Create the tables and the demo data
```bash
npm run db:reset
```
This creates every table, loads the City of Kigali places (provinces down to villages) and adds the demo accounts and listings. Run it again whenever you want to start from a clean database. **It deletes all data**, so do not run it on data you want to keep.

### 6. Start the app
```bash
npm run dev
```
- Website: http://localhost:5173
- API: http://localhost:4000 (check http://localhost:4000/api/health)

Stop both with `Ctrl + C`.

**Demo accounts** (password `demo1234` for all):
| Role | Email |
|---|---|
| Student | `student@demo.ur` |
| Landlord | `landlord@demo.ur` |
| Administrator | `admin@demo.ur` |

Demo accounts never receive emails.

### 7. Optional extras
The app runs without these. Each one turns on a feature. Restart `npm run dev` after changing a `.env` file.

**Maps (Mapbox)**: the landlord location picker and the map on each listing.
1. Make a free account at https://account.mapbox.com and copy the **default public token** (it starts with `pk.`).
2. In `apps/web/.env`: `VITE_MAPBOX_TOKEN=pk....`

Without it, the map areas say the map is not available, and place names and Google Maps links still work.

**Sign in with Google**
1. In https://console.cloud.google.com create a project, then go to **Google Auth Platform**:
   - **Branding**: an app name and your email.
   - **Audience**: External. While the app is in Testing, add every Google account that will sign in under **Test users**.
   - **Clients**: Create client → Web application. Under **Authorised JavaScript origins** add `http://localhost:5173`, and under **Authorised redirect URIs** add `http://localhost:5173/google-callback.html`.
2. Copy the **Client ID** into both files:
   - `apps/api/.env`: `GOOGLE_CLIENT_ID=...`
   - `apps/web/.env`: `VITE_GOOGLE_CLIENT_ID=...`

Without it, the Google button is hidden. New Google settings can take from a few minutes to a few hours to start working.

**Real email (Gmail)**: notifications, password reset links and support replies.
1. On the Gmail account that will send the emails, turn on **2-Step Verification**, then create an **App Password** at https://myaccount.google.com/apppasswords.
2. In `apps/api/.env`:
   ```
   SMTP_HOST=smtp.gmail.com
   SMTP_PORT=465
   SMTP_USER=your.address@gmail.com
   SMTP_PASS=your 16-letter app password
   MAIL_FROM=your.address@gmail.com
   ```
When `npm run dev` starts, the API says "Emails are sent through smtp.gmail.com". Without these, every email is printed in the API console instead, which is handy during development: password reset links appear there.

---

## Everyday commands
| Command | What it does |
|---|---|
| `npm run dev` | Starts the API and the website together |
| `npm run db:migrate` | Applies new database changes (after pulling new code) |
| `npm run db:seed` | Adds the demo data |
| `npm run db:reset` | Deletes everything, rebuilds the tables and adds the demo data |
| `npm run lint` | Checks code style |
| `npm run typecheck` | Checks TypeScript types |
| `npm test` | Unit and API tests (they use a separate `urcst_housing_test` database, created for you) |
| `npm run e2e` | End-to-end browser tests. The first time, run `npx playwright install` |

After you pull new code: `npm install`, then `npm run db:migrate`, then `npm run dev`.

## When something goes wrong
| Problem | Fix |
|---|---|
| "Could not reach the database" | Open Docker Desktop, then `docker compose up -d db`. |
| "The API settings are not valid" | `apps/api/.env` is missing or `JWT_SECRET` is shorter than 32 characters (step 3). |
| Port 5173 or 4000 is in use | Another app uses it. Stop it, or stop the old `npm run dev` with `Ctrl + C`. |
| `EPERM ... query_engine` on Windows | Stop `npm run dev`, then run the command again. |
| Map says it is not available | Add `VITE_MAPBOX_TOKEN` (step 7) and restart. |
| Nothing happens on the Google button | Allow pop-ups for `localhost:5173`. |
| No Google button | Add the Google Client ID to both `.env` files (step 7) and restart. |
| Google says the origin is not allowed, `redirect_uri_mismatch`, or access is blocked | Add `http://localhost:5173` as an origin, `http://localhost:5173/google-callback.html` as a redirect URI and your account as a test user, then wait a few minutes. |
| Emails do not arrive | Check the API console for errors, the SMTP settings in `apps/api/.env`, and your spam folder. |

## Project documents
```
CLAUDE.md                  Rules for working in this repo (also read by Claude Code)
docs/01-product-spec.md    Roles, scope, screens, journeys, demo data
docs/02-data-model.md      Database schema
docs/03-api.md             REST endpoints and permissions
docs/04-design-system.md   Design tokens, components, accessibility, wording rules
docs/05-build-plan.md      Build phases and the progress log
reference/prototype.html   The approved clickable prototype (open it in a browser)
```

Place data: "Rwanda Admin Boundaries and Villages" (NISR), World Bank Data Catalog, CC BY 4.0. See `apps/api/prisma/data/README.md`.
