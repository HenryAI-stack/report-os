# report-os

Collect and evaluate KPIs from different environments, visualise them and send reports by email — at zero cost.

**Live:** https://henryai-stack.github.io/report-os/

## Architecture

| Part | Technology | Cost |
|---|---|---|
| Frontend | React + Vite, hosted on GitHub Pages | free |
| Login | Firebase Auth (Google), restricted to `maximilianb@gmail.com` | free (Spark plan) |
| Data | Private repo [`report-os-data`](https://github.com/HenryAI-stack/report-os-data) via GitHub REST API | free |
| Credentials | GitHub Actions secrets in `report-os-data`, encrypted in the browser (libsodium sealed box) | free |
| Collection & email (next phase) | GitHub Actions cron in `report-os-data` + Gmail SMTP | free (2,000 min/month private) |

This repo contains **code only**. Every project, API definition and later every metric snapshot is written to
`report-os-data`. The app syncs on load, when the tab regains focus, and on each change; each save is a commit.

## Access model

1. **Google sign-in** — only addresses in `ALLOWED_EMAILS` (`src/config.js`) get past the login screen.
2. **GitHub token** — the private data repo can only be read with a fine-grained PAT scoped to
   `report-os-data` (Contents, Secrets, Actions: read/write). It is entered once per browser and kept in local storage.
   Without it, even a signed-in user sees nothing.

## Setup

1. Firebase console → create (or reuse) a project → *Authentication* → enable **Google** provider.
2. *Authentication → Settings → Authorized domains* → add `henryai-stack.github.io` (and `cloudplay.at` if you link it there).
3. *Project settings → Your apps → Web app* → copy the config values into repo variables
   (*Settings → Secrets and variables → Actions → Variables*):
   `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`.
4. Re-run the *Deploy to GitHub Pages* workflow.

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
- [ ] KPI definitions per project
- [ ] Chart / diagram definitions
- [ ] Scheduled collection via GitHub Actions in `report-os-data`
- [ ] HTML email reports
