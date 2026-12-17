<p align="center">
  <img src="public/img/docentai-logo-144.png" alt="DocentAI" width="120">
</p>

<p align="center">
  <a href="https://github.com/DocentAI-Org/frontend/actions/workflows/ci.yml"><img src="https://github.com/DocentAI-Org/frontend/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0-blue.svg" alt="License"></a>
</p>

# DocentAI Frontend

DocentAI is a teacher-guided AI tutor. The teacher uploads and validates the course material; the
tutor answers students **only** from that material, cites the document and section of every answer,
and says plainly when the material does not cover a question. Beyond answering, it gives feedback
on worked exercises, notices recurring mistakes, adapts quizzes to each student, and shows the
teacher where the class is struggling. It works for any subject, from secondary-school maths to
university courses.

This repository is the Next.js 16 (App Router) web app: students chat with the tutor, submit
exercises, take quizzes and follow their progress; teachers manage courses, material, tutor
settings and corrections, and follow their class; admins manage accounts. It talks to the DocentAI
API v1 ([`DocentAI-Org/backend`](https://github.com/DocentAI-Org/backend)) and uses Supabase Auth
for sessions. Spanish is the pilot language; English is complete for every feature.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/student-chat-dark.png">
  <img src="docs/images/student-chat-light.png" alt="A student asks the course tutor how to solve 2x = 4. The tutor answers from the teacher's material and cites it: equations.md, section 3.2, with a link to the passage. Below, the student's remaining daily messages.">
</picture>

<table>
  <tr>
    <td width="50%">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/images/teacher-dashboard-dark.png">
        <img src="docs/images/teacher-dashboard-light.png" alt="The teacher dashboard of a course: repeated errors by topic, with counts, students affected and the most frequent error type, and below, students who may need help.">
      </picture>
    </td>
    <td width="50%">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/images/sign-in-dark.png">
        <img src="docs/images/sign-in-light.png" alt="The sign-in page: an example of a cited tutor answer next to the form, which accepts an email or a student code, and the IMFAHE acknowledgement in the footer.">
      </picture>
    </td>
  </tr>
  <tr>
    <td align="center">Teacher dashboard</td>
    <td align="center">Sign-in</td>
  </tr>
</table>

The screenshots come from the typed mock backend used by the E2E tests (`tests/app/mock-api`),
with fictitious people.

The design system lives in the app: tokens in `src/app/theme.css`, described in `DESIGN.md`. The
static HTML prototype that guided the first screens is archived in the `archive/prototype` branch
(tag `prototype-final`).

## Getting started

```bash
npm install
cp .env.example .env.local   # then fill in the values below
npm run dev                  # http://localhost:3000
```

| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase Auth URL (`http://127.0.0.1:54321` locally) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `PUBLISHABLE_KEY` from `npx supabase status -o env` in the backend repo |
| `API_BASE_URL` | DocentAI API, called from the Next.js server only (`http://localhost:8000`) |
| `PSEUDONYM_EMAIL_DOMAIN` | Pseudonymous students sign in with a code; their auth email is `<code>@<domain>` |
| `STUDY_QUESTIONNAIRES` | `on` shows the study questionnaires card on "Mis cursos"; hidden otherwise (off for now) |
| `PRIVACY_CONTACT_EMAIL` | Contact shown on `/about` |
| `APP_ENVIRONMENT` | `staging` or `production` on those deployments; unset locally (see Deployment) |
| `DEMO_MODE` | `on` runs the demo: no backend needed (see below); the Supabase, API and environment variables above are then ignored |

To run against the real backend, start it as described in its README (Supabase, Ollama,
`uvicorn`, `scripts/seed_dev.py`).

### Demo mode

`DEMO_MODE=on npm run dev` runs the app with no backend: its API and Auth calls are answered in
process by the typed mock of the E2E tests (`tests/app/mock-api/demo.ts`), loaded with sample
data: four teachers, twelve courses (secondary maths, language and history, and first-year
university computing) with their material, topics and question banks, three class groups of
26–29 students, and eight weeks of activity generated per student (chats, exercises, quizzes,
pre/post tests, teacher corrections), so the dashboards and lists show realistic volumes. The
material and class lists are in `tests/app/mock-api/demo-data/`, shared with the backend's seed
script. The sign-in page lists the sample accounts
with one-click buttons, and a notice on every page says the data is fictitious. Changes live in
the server's memory: every visitor sees them, and the data starts over every hour (and whenever
the server restarts).

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` / `build` / `start` | Next.js development server, production build, production server |
| `npm run lint` · `npm run typecheck` | ESLint (with SonarJS rules) · route types and TypeScript |
| `npm run knip` | Unused files, exports and dependencies |
| `npm run test` | Unit and component tests (Vitest + Testing Library, `tests/app/unit`) |
| `npm run test:e2e:app` | App E2E with axe (Playwright, desktop 1440 px and mobile 390 px) against the typed mock backend in `tests/app/mock-api`; starts the mock and the app itself |
| `npm run test:e2e:integration` | The same suite against the real local stack and an app started with `npm run dev` |
| `npm run test:e2e:demo` | Demo mode E2E with axe (`tests/app/demo`); starts the app with `DEMO_MODE=on` |
| `npm run api:types` · `api:check` | Regenerate / check `src/lib/api/schema.d.ts` from the pinned contract `contracts/backend-openapi.json` |

## Structure

```text
src/
├── proxy.ts            # Supabase session refresh, signed-out redirect to /sign-in
├── lib/api/            # typed API client (server-only), one module per area
├── lib/auth/           # Supabase server client, role guards, sign-in identifiers
├── components/         # design system components (AppShell, StudentShell, …)
└── app/                # (public), (student), (teacher), (admin) route groups
messages/es.json · en.json   # ES and EN catalogs (next-intl)
contracts/backend-openapi.json  # the backend contract the API types are generated from
```

## Deployment (Vercel)

Two Vercel projects deploy this repository through Vercel's Git integration. Build settings for
both live in `vercel.ts` (install with `npm ci`, build with `npm run build`), and every response
carries `X-Robots-Tag: noindex`.

| Project | Branch | Environment | Settings |
|---|---|---|---|
| The demo (`docentai-project.vercel.app`) | `main` | demo | `DEMO_MODE=on`, no backend |
| DocentAI | `develop` (its preview) | **staging** | staging's Supabase and backend |
| DocentAI | `main` (production) | **production** | production's Supabase and backend |
| DocentAI | any other branch (previews) | demo | `DEMO_MODE=on`, so a pull request's preview needs no backend |

`develop` and `main` change only through pull requests with CI green (`CONTRIBUTING.md`), so
only checked code reaches staging and production. The backend of each environment is deployed
from the backend repository, as its README says.

After every staging or production deployment, the **Deployment check** workflow opens the
deployment's sign-in page and `/health`. For up to five minutes it waits until they answer with
the commit just deployed, the expected environment, a backend in the same environment and a
reachable Supabase Auth. It records the result on the commit as the status
`deployment-check/staging` or `deployment-check/production`. If it fails, its log says what was
not ok (for example `backend: wrong_environment` or `missing: API_BASE_URL`).
`curl https://<deployment>/health` shows the same, without any secret.

### Setting up the project (once)

1. **Vercel**: on the DocentAI account, import `DocentAI-Org/frontend` (framework preset:
   Next.js, root directory: the repository root). In Settings → Deployment Protection, turn
   Vercel Authentication off, so testers open staging without a Vercel account (staging has its
   own sign-in and only sample data). Keep "Automatically expose System Environment Variables"
   on: `/health` reports the commit from `VERCEL_GIT_COMMIT_SHA`.
2. **Variables** (Settings → Environment Variables), by scope:

   | Variable | Production | Preview, branch `develop` | Preview, all branches |
   |---|---|---|---|
   | `DEMO_MODE` | unset | `off` | `on` |
   | `APP_ENVIRONMENT` | `production` | `staging` | unset |
   | `NEXT_PUBLIC_SUPABASE_URL` | production project's URL | staging project's URL | unset |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | its publishable key | its publishable key | unset |
   | `API_BASE_URL` | production backend's URL | staging backend's URL | unset |
   | `STUDY_QUESTIONNAIRES` | `off` | `off` | unset |

   `PSEUDONYM_EMAIL_DOMAIN` and `PRIVACY_CONTACT_EMAIL` keep their defaults unless they change.
   The `NEXT_PUBLIC_` values are fixed when the app is built: after changing one, redeploy.
3. **Supabase** (each project, Authentication → URL Configuration): the site URL is that
   environment's frontend, and the redirect URLs include `<frontend>/**`, so that password-reset
   links lead back to it. Staging's frontend is the `develop` branch URL
   (`<project>-git-develop-<team>.vercel.app`).
4. **Backend**: its `ALLOWED_ORIGINS` in Railway is the same frontend URL.
5. **GitHub** (Settings → Secrets and variables → Actions → Variables): `VERCEL_PROJECT` is
   the Vercel project's name. The Deployment check runs only for that project, so the demo's
   deployments aren't checked.

No secret value goes in this repository or a log.

### Rolling back

- **Production**: in Vercel, Deployments → the previous production deployment → Instant
  Rollback (or `vercel rollback`). It takes seconds and doesn't rebuild; on the Hobby plan it
  goes back only to the immediately previous deployment. Then revert the release in `main`
  through a pull request, so the next release doesn't bring the fault back.
- **Staging**: revert the merge in `develop` through a pull request. Until it merges, point the
  branch URL at the previous deployment: `vercel alias set <previous-deployment-url>
  <project>-git-develop-<team>.vercel.app`.
- The backend is rolled back separately (backend README). The frontend works against a newer
  backend, since API changes are additive.

## Use of Generative AI

DocentAI is developed with AI coding agents, mostly Claude, under the guidance of the team. The
specifications, agent configuration and evaluation tools live in a separate repository and evolve
with the project; they are not a validated methodology for agentic software development.

Every change goes through AI code review and the checks above: ESLint with SonarJS rules, knip,
type checking, the API contract check, unit tests and E2E tests with axe accessibility checks,
plus CodeQL on every pull request. Even so, the code may contain the usual issues of AI-generated
code, and bugs that will be fixed as they are found.

## Disclaimer

DocentAI is a research prototype under development, not a commercial product. It is provided
"as is", without warranty of any kind, as stated in its [license](LICENSE). Its answers come from a
language model and can be wrong even when they cite the material; teachers remain responsible
for the material they validate and for how the tutor is used in their courses. Never load real
student data into a development or test environment.

## Acknowledgements

<a href="https://imfahe.org"><img src="public/img/imfahe.logo.webp" alt="IMFAHE" width="160" align="right"></a>

DocentAI is funded by the [IMFAHE Foundation](https://imfahe.org) (International Mentoring
Foundation for the Advancement of Higher Education) through the IMFAHE Global Idea Competition –
Shark Tank 2026. *Proyecto financiado por la Fundación IMFAHE.*

## Team

| Member | Area |
|---|---|
| Miguel Romero | Product and development |
| Denisa-Andreea Constantinescu | Infrastructure and security |
| Génesis M. De León | Pedagogy |
| Laura M. Ezama | Study design and ethics |
| Mariano Soler | Finance and sustainability |

## License

Apache License, Version 2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE). The IMFAHE logo is a
trademark of the IMFAHE Foundation and is not covered by this license.
