# report-os

Collect and evaluate KPIs from different environments, visualise them and send reports by email — at zero cost.

**Live:** https://henryai-stack.github.io/report-os/

## Architecture

| Part | Technology | Cost |
|---|---|---|
| Frontend | React + Vite, hosted on GitHub Pages | free |
| Login | Firebase Auth (Google), restricted to `maximilianb@gmail.com` | free (Spark plan) |
| Data | Private repo [`report-os-data`](https://github.com/HenryAI-stack/report-os-data) via GitHub REST API | free |
| GitHub token vault | Firestore (one document, owner-only security rules) | free (Spark plan) |
| Credentials | GitHub Actions secrets in `report-os-data`, encrypted in the browser (libsodium sealed box) | free |
| Collection & email (next phase) | GitHub Actions cron in `report-os-data` + Gmail SMTP | free (2,000 min/month private) |

This repo contains **code only**. Every project, API definition and later every metric snapshot is written to
`report-os-data`. The app syncs on load, when the tab regains focus, and on each change; each save is a commit.

## Access model

1. **Google sign-in** — only addresses in `ALLOWED_EMAILS` (`src/config.js`) get past the login screen.
2. **GitHub token** — the private data repo is accessed with one fine-grained PAT scoped to
   `report-os-data` (Contents, Secrets, Actions: read/write). It is entered **once** and stored in Firestore
   (`vault/github`). `firestore.rules` lets only `maximilianb@gmail.com` (verified) read or write it, so every
   device picks it up automatically after Google sign-in. The browser keeps it in memory only.

## Setup

1. Firebase console → create (or reuse) a project → *Authentication* → enable **Google** provider.
2. *Authentication → Settings → Authorized domains* → add `henryai-stack.github.io` (and `cloudplay.at` if you link it there).
3. *Project settings → Your apps → Web app* → copy the config values into repo variables
   (*Settings → Secrets and variables → Actions → Variables*):
   `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`.
4. *Build → Firestore Database* → **Create database** (production mode, any EU location).
5. *Firestore → Rules* → paste the contents of [`firestore.rules`](firestore.rules) → **Publish**.
6. Re-run the *Deploy to GitHub Pages* workflow (or push to `main`).

## Local development

```bash
npm install
npm run dev                       # needs Firebase config in .env.local
VITE_DEV_BYPASS=1 npm run dev     # skips login, uses an in-memory demo store (dev only, never in builds)
```

## Roadmap

- [x] Google login (single account), data repo connection
- [x] Projects overview, create/edit/delete
- [x] API connection catalog (22 connectors) with encrypted credential storage
- [x] Connection test per API (runs `test-connection.yml` in report-os-data, shows status, timing and a data preview)
- [x] Left sidebar navigation (overview, connectors, project list)
- [x] LogicMonitor (LMv1 / bearer) and Datadog (API + application key, site selector) connectors with connection tests
- [x] PeopleOS connector: work schedule, team roster, 1:1s, follow-ups (decrypted in GitHub Actions)
- [x] KPI definitions per project (PeopleOS: weekly coverage, workload hours min/max, absence overview)
- [x] Charts: line, min–max range, stacked bars (+ table view, hover tooltips)
- [x] Daily + on-demand collection via `collect.yml` in `report-os-data`
- [ ] HTML email reports
- [x] PowerPoint slides of the starred KPIs (☆ on each tile): overview slide + one slide per KPI with native, editable charts
      (`src/lib/slides.js`, pptxgenjs in the browser, loaded only when the slides are built). Default source = the last
      finished week from the weekly snapshot (values + charts as of that Sunday), progress against the previous week;
      "Save week N now" in the dialog takes that snapshot when the Tuesday run hasn't happened yet
