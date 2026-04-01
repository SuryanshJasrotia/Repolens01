# 🤖 RepoLens — AI PR Reviewer

> An AI-powered platform that automatically reviews your GitHub Pull Requests using **RAG (Retrieval-Augmented Generation)** and **Google Gemini**, giving context-aware, intelligent code review feedback — like having a senior developer watching every PR, 24/7.

---

## 📖 Table of Contents

- [What Does This App Do?](#-what-does-this-app-do)
- [How It Works (The Big Picture)](#-how-it-works-the-big-picture)
- [Architecture Diagram](#-architecture-diagram)
- [Tech Stack](#-tech-stack)
- [Project Structure](#-project-structure)
- [User Flows (Step by Step)](#-user-flows-step-by-step)
  - [Flow 1: Sign Up / Login](#flow-1-sign-up--login)
  - [Flow 2: Viewing Your Repositories](#flow-2-viewing-your-repositories)
  - [Flow 3: Enabling AI Review on a Repository](#flow-3-enabling-ai-review-on-a-repository)
  - [Flow 4: A Pull Request Gets Reviewed Automatically](#flow-4-a-pull-request-gets-reviewed-automatically)
  - [Flow 5: Viewing a Review](#flow-5-viewing-a-review)
- [How RAG Works Here](#-how-rag-works-here)
- [Database Schema](#-database-schema)
- [API Routes](#-api-routes)
- [Background Jobs (Inngest)](#-background-jobs-inngest)
- [Environment Variables](#-environment-variables)
- [Getting Started](#-getting-started)
- [Development Commands](#-development-commands)

---

## 🎯 What Does This App Do?

Imagine you push a Pull Request on GitHub. Within seconds, an AI bot reads your code changes, **understands the context of your entire repository**, and posts a detailed review comment on your PR — pointing out bugs, suggesting improvements, and analyzing architectural impact.

**That's exactly what RepoLens does.**

It's not just a dumb linter. It uses **RAG** to first learn your codebase (by storing it as vector embeddings in Pinecone), and then when a PR comes in, it retrieves the most relevant parts of your code to give the AI (Gemini) full context before writing the review.

---

## 🧠 How It Works (The Big Picture)

Here's the simplified story of what happens end-to-end:

```
1. You sign in with GitHub
2. You see your repos and flip the "AI Review" switch ON for a repo
3. Your codebase gets indexed (turned into embeddings and stored in Pinecone)
4. Someone opens a Pull Request on that repo
5. GitHub sends a webhook to our app
6. Our app fetches the PR diff
7. It searches Pinecone for code related to the diff (RAG retrieval)
8. It sends the diff + related code context to Google Gemini
9. Gemini returns a structured review (summary, issues, suggestions)
10. The review is saved to our database AND posted as a comment on the GitHub PR
```

---

## 🏗 Architecture Diagram

```
┌──────────────────────────────────────────────────────────────────────┐
│                          USER'S BROWSER                              │
│                                                                      │
│   ┌─────────────┐     ┌───────────────────┐     ┌────────────────┐  │
│   │  Login Page  │────▶│  Dashboard Page    │────▶│  Review Page   │  │
│   │  (page.tsx)  │     │  (dashboard/       │     │  (reviews/     │  │
│   │              │     │    page.tsx)        │     │    [id]/       │  │
│   │  "Sign in    │     │                    │     │    page.tsx)   │  │
│   │   w/ GitHub" │     │  Lists repos +     │     │               │  │
│   │              │     │  toggle AI switch  │     │  Shows full   │  │
│   └──────┬───────┘     └────────┬───────────┘     │  AI review    │  │
│          │                      │                  └───────────────┘  │
└──────────┼──────────────────────┼────────────────────────────────────┘
           │                      │
           ▼                      ▼
┌──────────────────────────────────────────────────────────────────────┐
│                       NEXT.JS API ROUTES                             │
│                                                                      │
│   /api/auth/[...all]     →  Better Auth (GitHub OAuth)               │
│   /api/repositories      →  Fetch user's repos from GitHub App       │
│   /api/repositories/toggle → Enable/disable AI for a repo            │
│   /api/webhooks/github   →  Receive PR events from GitHub            │
│   /api/inngest           →  Inngest function execution endpoint      │
└──────────────────────────────┬───────────────────────────────────────┘
                               │
              ┌────────────────┼────────────────┐
              ▼                ▼                ▼
┌──────────────────┐ ┌─────────────────┐ ┌───────────────┐
│    PostgreSQL    │ │     Inngest     │ │   GitHub API  │
│    (Prisma ORM)  │ │  (Background    │ │   (Octokit)   │
│                  │ │   Job Queue)    │ │               │
│  • Users         │ │                 │ │  • Fetch repos│
│  • Sessions      │ │  Two functions: │ │  • Fetch diffs│
│  • Accounts      │ │  1. Index Repo  │ │  • Post       │
│  • Repositories  │ │  2. Process PR  │ │    comments   │
│  • Pull Requests │ │                 │ │               │
│  • Reviews       │ └───────┬─────────┘ └───────────────┘
└──────────────────┘         │
                             │ calls
              ┌──────────────┼──────────────┐
              ▼                             ▼
┌──────────────────────┐     ┌──────────────────────┐
│   Google Gemini AI   │     │     Pinecone          │
│                      │     │  (Vector Database)    │
│  • text-embedding-004│     │                       │
│    (creates vectors) │     │  Stores code chunks   │
│                      │     │  as vector embeddings │
│  • gemini-2.5-pro    │     │  for similarity       │
│    (writes reviews)  │     │  search (RAG)         │
└──────────────────────┘     └───────────────────────┘
```

---

## 🛠 Tech Stack

| Layer | Technology | What It Does |
|---|---|---|
| **Frontend** | Next.js 16 + React 19 | Renders the web pages (login, dashboard, review pages) |
| **Styling** | Tailwind CSS 4 + shadcn/ui | Makes everything look sleek with a dark theme |
| **Auth** | Better Auth | Handles "Sign in with GitHub" (OAuth) |
| **Database** | PostgreSQL + Prisma ORM | Stores users, repos, pull requests, and AI reviews |
| **GitHub Integration** | Octokit + GitHub App | Fetches repos, reads PR diffs, posts review comments |
| **AI / LLM** | Google Gemini (2.5 Pro) | Generates the actual code review text |
| **Embeddings** | Gemini text-embedding-004 | Converts code into number-vectors for similarity search |
| **Vector DB** | Pinecone | Stores and searches code embeddings (the "R" in RAG) |
| **Background Jobs** | Inngest | Runs long tasks (indexing repos, processing PRs) in the background |
| **Webhooks** | @octokit/webhooks | Verifies and processes incoming GitHub webhook events |

---

## 📁 Project Structure

```
a:\aaRepo\
├── prisma/
│   └── schema.prisma          # Database schema (all tables defined here)
├── src/
│   ├── app/
│   │   ├── page.tsx            # Landing / Login page
│   │   ├── layout.tsx          # Root layout (dark theme, Inter font)
│   │   ├── globals.css         # Global styles
│   │   ├── api/
│   │   │   ├── auth/
│   │   │   │   └── [...all]/
│   │   │   │       └── route.ts        # Better Auth catch-all route
│   │   │   ├── repositories/
│   │   │   │   ├── route.ts            # GET: fetch user's GitHub repos
│   │   │   │   └── toggle/
│   │   │   │       └── route.ts        # POST: enable/disable AI review
│   │   │   ├── webhooks/
│   │   │   │   └── github/
│   │   │   │       └── route.ts        # POST: receive GitHub PR webhooks
│   │   │   └── inngest/
│   │   │       └── route.ts            # Inngest function serving endpoint
│   │   └── dashboard/
│   │       ├── layout.tsx              # Dashboard layout (navbar, auth guard)
│   │       ├── page.tsx                # Dashboard home (list repositories)
│   │       └── reviews/
│   │           └── [id]/
│   │               └── page.tsx        # Individual review detail page
│   ├── components/
│   │   ├── RepoCard.tsx                # Repository card with AI toggle switch
│   │   └── ui/                         # shadcn/ui components (button, card, etc.)
│   ├── inngest/
│   │   ├── client.ts                   # Inngest client instance
│   │   └── functions/
│   │       ├── index_repository.ts     # Background job: index repo into Pinecone
│   │       └── process_pull_request.ts # Background job: AI review a PR
│   └── lib/
│       ├── auth.ts             # Better Auth server config (GitHub OAuth)
│       ├── auth-client.ts      # Better Auth client config (React hooks)
│       ├── gemini.ts           # Google Gemini AI client + helper functions
│       ├── github.ts           # GitHub App client (Octokit)
│       ├── pinecone.ts         # Pinecone vector DB client
│       ├── prisma.ts           # Prisma ORM client (with pg adapter)
│       └── utils.ts            # Utility functions (cn for classnames)
├── .env                        # Environment variables (secrets, API keys)
├── package.json                # Dependencies and scripts
└── next.config.ts              # Next.js configuration
```

---

## 🚶 User Flows (Step by Step)

### Flow 1: Sign Up / Login

```
┌─────────┐     ┌──────────────┐     ┌───────────────┐     ┌──────────────┐
│  User    │────▶│  Landing     │────▶│  GitHub OAuth  │────▶│  Dashboard   │
│  visits  │     │  Page (/)    │     │  (Better Auth  │     │  (/dashboard)│
│  the app │     │              │     │   + GitHub)    │     │              │
└─────────┘     └──────────────┘     └───────────────┘     └──────────────┘
```

**What happens behind the scenes:**

1. User opens the app → lands on `src/app/page.tsx`
2. The page checks if the user already has a session using `authClient.useSession()`
3. **If already logged in**: automatically redirected to `/dashboard`
4. **If not logged in**: shows a card with a "Continue with GitHub" button
5. User clicks the button → `authClient.signIn.social({ provider: "github" })` is called
6. User is redirected to GitHub's OAuth page to grant permissions
7. GitHub sends the user back to our app with an auth code
8. **Better Auth** (running at `/api/auth/[...all]`) exchanges the code for:
   - An **access token** (stored in the `account` table)
   - User info like name, email, avatar (stored in the `user` table)
   - A **session** (stored in the `session` table)
9. User is redirected to `/dashboard` ✅

**Files involved:**
- `src/app/page.tsx` — Login UI
- `src/lib/auth-client.ts` — Client-side auth hooks (useSession, signIn)
- `src/lib/auth.ts` — Server-side auth config (GitHub OAuth provider, Prisma adapter)
- `src/app/api/auth/[...all]/route.ts` — Auth API catch-all (handles all auth requests)

---

### Flow 2: Viewing Your Repositories

```
┌──────────┐     ┌──────────────────┐     ┌────────────────┐     ┌──────────────┐
│Dashboard │────▶│ GET /api/         │────▶│ GitHub API     │────▶│ Repos shown  │
│  loads   │     │   repositories   │     │ (list installs │     │ as cards     │
│          │     │                  │     │  + their repos)│     │ with toggles │
└──────────┘     └──────────────────┘     └────────────────┘     └──────────────┘
```

**What happens behind the scenes:**

1. Dashboard page (`src/app/dashboard/page.tsx`) mounts and calls `fetch("/api/repositories")`
2. The API route (`src/app/api/repositories/route.ts`) does these steps:
   - **Verifies the session**: calls `auth.api.getSession()` — if not logged in, returns 401
   - **Gets the GitHub access token**: looks up the user's `account` record in the DB (the token stored during OAuth login)
   - **Calls GitHub API**: uses the access token to call `listInstallationsForAuthenticatedUser()` — this lists all GitHub App installations the user has access to
   - **For each installation**: calls `listInstallationReposForAuthenticatedUser()` — gets all repos that installation covers
   - **Syncs with local DB**: checks which repos already exist in our `repository` table and whether AI is enabled for them
   - **Returns merged data**: each repo object includes GitHub data + our local `isAiEnabled` status
3. The dashboard renders a grid of `RepoCard` components
4. Each card shows the repo name, owner, privacy status, and an **AI toggle switch**

**Files involved:**
- `src/app/dashboard/page.tsx` — Dashboard UI
- `src/app/dashboard/layout.tsx` — Dashboard layout (navbar, auth guard, logout)
- `src/app/api/repositories/route.ts` — API that fetches + merges repo data
- `src/components/RepoCard.tsx` — Individual repo card component

---

### Flow 3: Enabling AI Review on a Repository

```
┌──────────┐     ┌──────────────────┐     ┌────────────────┐     ┌──────────────┐
│ User     │────▶│ POST /api/        │────▶│ Prisma upsert  │────▶│ Toggle turns │
│ flips    │     │  repositories/   │     │ (save repo to  │     │ blue, toast  │
│ toggle   │     │  toggle          │     │  database)     │     │ shows success│
└──────────┘     └──────────────────┘     └────────────────┘     └──────────────┘
```

**What happens behind the scenes:**

1. User clicks the toggle switch on a `RepoCard`
2. `RepoCard` calls `onToggle(!enabled)`, which triggers `handleToggle` in the dashboard
3. Dashboard sends a `POST /api/repositories/toggle` with:
   ```json
   { "repo": { "githubId": 12345, "name": "my-repo", ... }, "isEnabled": true }
   ```
4. The toggle API route (`src/app/api/repositories/toggle/route.ts`):
   - Verifies the session (auth check)
   - **Upserts** the repository in the database — if it doesn't exist yet, creates it; if it does, updates `isAiEnabled`
   - The `isAiEnabled` flag is what controls whether incoming PRs get reviewed
5. A success toast notification appears in the UI
6. The card glows blue and shows "AI Review Active" ✨

**Why upsert?** The repo might not be in our DB yet (user never toggled it before). An upsert creates it if missing, updates it if present.

**Files involved:**
- `src/components/RepoCard.tsx` — Toggle switch UI + loading state
- `src/app/api/repositories/toggle/route.ts` — Save the toggle state to DB

---

### Flow 4: A Pull Request Gets Reviewed Automatically

This is the **core magic** of the app. It happens entirely in the background without the user doing anything.

```
┌──────────┐     ┌──────────────────┐     ┌───────────────┐     ┌──────────────┐
│ Someone  │────▶│ GitHub sends     │────▶│ Webhook route │────▶│ Inngest      │
│ opens a  │     │ webhook to       │     │ verifies +    │     │ background   │
│ PR on    │     │ /api/webhooks/   │     │ dispatches    │     │ job starts   │
│ GitHub   │     │ github           │     │ event         │     │              │
└──────────┘     └──────────────────┘     └───────────────┘     └──────┬───────┘
                                                                       │
                ┌──────────────────────────────────────────────────────┘
                ▼
┌──────────────────────────────────────────────────────────────────────┐
│                    INNGEST: process_pull_request                     │
│                                                                      │
│  Step 1: fetch-repo          → Check db: is this repo tracked?       │
│                                Is AI enabled? If not, skip.          │
│                                                                      │
│  Step 2: record-pr           → Create/update PullRequest record      │
│                                Status = "PROCESSING"                 │
│                                                                      │
│  Step 3: fetch-diff          → Call GitHub API to get the PR diff     │
│                                (the actual code changes)             │
│                                                                      │
│  Step 4: rag-retrieval       → Embed the diff → search Pinecone      │
│                                → get 5 most related code chunks      │
│                                (THIS IS THE RAG PART! 🧠)           │
│                                                                      │
│  Step 5: gemini-review       → Send diff + context to Gemini AI      │
│                                → Get structured JSON review          │
│                                                                      │
│  Step 6: save-review         → Save review to database               │
│                                Status = "COMPLETED"                  │
│                                                                      │
│  Step 7: post-github-comment → Post the review as a comment on       │
│                                the GitHub Pull Request               │
└──────────────────────────────────────────────────────────────────────┘
```

**What happens behind the scenes (detailed):**

1. A developer opens/updates/reopens a PR on a GitHub repo that has our GitHub App installed
2. **GitHub sends a webhook** POST request to `/api/webhooks/github`
3. The webhook route:
   - Verifies the signature using `@octokit/webhooks` (ensures it really came from GitHub)
   - Checks if it's a `pull_request` event with action `opened`, `synchronize`, or `reopened`
   - Extracts the key data: `installationId`, `repoId`, `repoName`, `owner`, `pullNumber`, `headSha`
   - Sends an event to **Inngest**: `{ name: "github.pull_request", data: { ... } }`
4. **Inngest picks up the event** and runs `processPullRequest` function in the background
5. The function runs through 7 steps (each retryable independently thanks to Inngest):
   - **fetch-repo**: Finds the repo in our DB. If not found or AI is disabled → skip
   - **record-pr**: Creates or updates a `PullRequest` record with status `PROCESSING`
   - **fetch-diff**: Uses GitHub API via Octokit to download the raw diff text of the PR
   - **rag-retrieval**: Embeds the diff using Gemini's embedding model, queries Pinecone for the 5 most similar code chunks from the repo (this gives the AI context!)
   - **gemini-review**: Constructs a prompt with the diff + retrieved context, sends it to Gemini 2.5 Pro, gets back a structured JSON review
   - **save-review**: Saves the review (summary, issues, architectural impact, suggestions) to the `review` table
   - **post-github-comment**: Posts a formatted review comment directly on the GitHub PR

**Files involved:**
- `src/app/api/webhooks/github/route.ts` — Receives and verifies webhooks
- `src/inngest/client.ts` — Inngest client instance
- `src/inngest/functions/process_pull_request.ts` — The main PR processing pipeline
- `src/lib/github.ts` — GitHub App client for API calls
- `src/lib/gemini.ts` — Gemini AI (embeddings + review generation)
- `src/lib/pinecone.ts` — Pinecone vector DB client
- `src/app/api/inngest/route.ts` — Inngest HTTP endpoint (serves the functions)

---

### Flow 5: Viewing a Review

```
┌──────────┐     ┌──────────────────┐     ┌───────────────┐
│ User     │────▶│ /dashboard/      │────▶│ Prisma query  │
│ clicks   │     │  reviews/[id]    │     │ fetches review│
│ a review │     │                  │     │ + PR + repo   │
│ link     │     │  Server-rendered │     │ data          │
└──────────┘     └──────────────────┘     └───────────────┘
```

**What happens behind the scenes:**

1. User navigates to `/dashboard/reviews/[reviewId]`
2. This is a **Server Component** (no `"use client"` at the top!) — it runs on the server
3. It directly queries the database using Prisma:
   ```ts
   prisma.review.findUnique({
     where: { id: params.id },
     include: { pullRequest: { include: { repository: true } } }
   })
   ```
4. The page renders four sections:
   - **Review Summary** — Gemini's explanation of what the PR does
   - **Architectural Impact** — How the changes fit into the broader codebase
   - **Detected Issues** — A list of problems found, with severity levels (LOW / MEDIUM / HIGH)
   - **Suggestions for Improvement** — Actionable tips to make the code better
5. All text is rendered using `react-markdown` for rich formatting

**Files involved:**
- `src/app/dashboard/reviews/[id]/page.tsx` — Review detail page (server component)

---

## 🔍 How RAG Works Here

**RAG = Retrieval-Augmented Generation**. Here's the newbie-friendly explanation:

### The Problem
If you just send a code diff to an AI and say "review this", the AI has no idea about the rest of your codebase. It can't know your naming conventions, architecture patterns, or related files.

### The Solution (RAG)

**Step 1: Indexing (one-time per repo)**
```
Your Codebase → split into chunks → Gemini Embeddings → stored in Pinecone
```
- Each file in your repo is split into ~1500-character chunks
- Each chunk is converted into a **vector embedding** — a list of 768 numbers that represent the "meaning" of that code
- These vectors are stored in **Pinecone** (a database optimized for searching by similarity)

**Step 2: Retrieval (every PR)**
```
PR Diff → embed it → search Pinecone → find the 5 most related code chunks
```
- When a PR comes in, we embed the diff
- We search Pinecone for the 5 chunks most similar to the diff
- These are likely the files and patterns most relevant to the changes

**Step 3: Generation (every PR)**
```
PR Diff + Retrieved Context → Gemini 2.5 Pro → Structured Review
```
- We give Gemini both the diff AND the retrieved context
- Now the AI can say things like "this change conflicts with the pattern established in utils.ts" because it actually **has** that context

---

## 🗄 Database Schema

```
┌───────────┐     ┌───────────┐     ┌──────────────┐     ┌───────────┐
│   User    │────▶│  Account  │     │  Repository  │────▶│PullRequest│────▶│  Review   │
│           │     │           │     │              │     │           │     │           │
│ id        │     │ id        │     │ id           │     │ id        │     │ id        │
│ name      │     │ accountId │     │ githubId     │     │ repoId    │     │ prId      │
│ email     │     │ providerId│     │ name         │     │ prNumber  │     │ summary   │
│ image     │     │ userId ──▶│     │ fullName     │     │ headSha   │     │ issues    │
│ createdAt │     │ accessTkn │     │ owner        │     │ status    │     │ archImpact│
│ updatedAt │     │ refreshTkn│     │ userId ─────▶│     │ createdAt │     │ suggest.  │
└───────────┘     │ scope     │     │ isAiEnabled  │     │ updatedAt │     │ status    │
      │           │ createdAt │     │ installId    │     └───────────┘     │ createdAt │
      │           └───────────┘     │ createdAt    │                       └───────────┘
      │                             │ updatedAt    │
      │           ┌───────────┐     └──────────────┘
      └──────────▶│  Session  │
                  │           │
                  │ id        │
                  │ token     │
                  │ userId ──▶│
                  │ expiresAt │
                  │ ipAddress │
                  │ userAgent │
                  └───────────┘

      ┌──────────────┐
      │ Verification │  (used by Better Auth for email verification flows)
      │              │
      │ id           │
      │ identifier   │
      │ value        │
      │ expiresAt    │
      └──────────────┘
```

### Table Purposes:

| Table | Purpose |
|---|---|
| **User** | Stores user profile info (name, email, avatar from GitHub) |
| **Session** | Tracks active login sessions (cookie-based) |
| **Account** | Links a user to their GitHub account; stores OAuth access/refresh tokens |
| **Verification** | Used internally by Better Auth for verification workflows |
| **Repository** | A GitHub repo tracked by the user; `isAiEnabled` controls whether PRs get reviewed |
| **PullRequest** | A PR on a tracked repo; has a status lifecycle: `PENDING → PROCESSING → COMPLETED / FAILED` |
| **Review** | The actual AI review output — summary, issues list, architectural impact, suggestions |

---

## 🌐 API Routes

| Route | Method | Purpose |
|---|---|---|
| `/api/auth/[...all]` | GET/POST | Better Auth catch-all — handles login, logout, session management |
| `/api/repositories` | GET | Fetches user's repos from GitHub App installations + merges with DB state |
| `/api/repositories/toggle` | POST | Enables or disables AI review for a repository (upserts to DB) |
| `/api/webhooks/github` | POST | Receives webhooks from GitHub when PRs are opened/updated/reopened |
| `/api/inngest` | GET/POST/PUT | Inngest's serving endpoint — runs background functions |

---

## ⚙️ Background Jobs (Inngest)

Inngest is used for long-running tasks that shouldn't block an HTTP request. Each function is broken into **steps** that can be retried independently if they fail.

### `index-repository` (Event: `repo.index`)
Indexes an entire repository into Pinecone for RAG:
1. Fetch repo details from DB
2. Get the full file tree from GitHub
3. Filter for code files only (`.ts`, `.js`, `.py`, etc., under 100KB)
4. Process files in batches of 10:
   - Fetch file content from GitHub
   - Split into 1500-char chunks
   - Generate embeddings via Gemini
   - Upsert vectors into Pinecone

### `process-pull-request` (Event: `github.pull_request`)
Processes a PR and generates an AI review:
1. Verify repo exists and AI is enabled
2. Record the PR in the database (status: PROCESSING)
3. Fetch the PR diff from GitHub
4. **RAG retrieval**: embed the diff, query Pinecone for related code
5. Generate a structured review using Gemini 2.5 Pro
6. Save the review to the database (status: COMPLETED)
7. Post the review as a comment on the GitHub PR

---

## 🔑 Environment Variables

Create a `.env` file in the project root with the following:

```env
# Database
DATABASE_URL=postgresql://username:password@host:5432/dbname

# Better Auth — GitHub OAuth (for user login)
GITHUB_CLIENT_ID=your_github_oauth_app_client_id
GITHUB_CLIENT_SECRET=your_github_oauth_app_client_secret

# GitHub App (for accessing repos and posting comments)
GITHUB_APP_ID=your_github_app_id
GITHUB_APP_PRIVATE_KEY="-----BEGIN RSA PRIVATE KEY-----\n...\n-----END RSA PRIVATE KEY-----"

# GitHub Webhook Secret (verifying webhook authenticity)
GITHUB_WEBHOOK_SECRET=your_webhook_secret

# Google Gemini AI
GEMINI_API_KEY=your_gemini_api_key

# Pinecone Vector Database
PINECONE_API_KEY=your_pinecone_api_key
PINECONE_INDEX_NAME=github-rag

# App URL
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

### How to get these keys:

| Variable | Where To Get It |
|---|---|
| `DATABASE_URL` | Any PostgreSQL provider (Neon, Supabase, Railway, or local) |
| `GITHUB_CLIENT_ID` / `SECRET` | [GitHub Developer Settings → OAuth Apps](https://github.com/settings/developers) |
| `GITHUB_APP_ID` / `PRIVATE_KEY` | [GitHub Developer Settings → GitHub Apps](https://github.com/settings/apps) |
| `GITHUB_WEBHOOK_SECRET` | Set during GitHub App creation (any strong random string) |
| `GEMINI_API_KEY` | [Google AI Studio](https://aistudio.google.com/apikey) |
| `PINECONE_API_KEY` | [Pinecone Console](https://app.pinecone.io/) |

---

## 🚀 Getting Started

### Prerequisites
- **Node.js** v18+
- **npm** (comes with Node.js)
- **PostgreSQL** database (local or hosted)
- A **GitHub OAuth App** and a **GitHub App** configured
- A **Pinecone** account with an index created
- A **Google Gemini** API key

### Installation

```bash
# 1. Clone the repository
git clone https://github.com/SuryanshJasrotia/Repolens01.git
cd Repolens01

# 2. Install dependencies
npm install

# 3. Set up environment variables
# Copy the template above into a .env file and fill in your values

# 4. Push the database schema
npx prisma db push

# 5. Generate Prisma Client
npx prisma generate

# 6. Start the development server
npm run dev
```

The app will be running at **http://localhost:3000** 🎉

---

## 💻 Development Commands

| Command | What It Does |
|---|---|
| `npm run dev` | Start the Next.js development server |
| `npm run build` | Build for production |
| `npm run start` | Start the production server |
| `npm run lint` | Run ESLint |
| `npx prisma db push` | Sync schema to database |
| `npx prisma generate` | Regenerate Prisma Client |
| `npx prisma studio` | Open Prisma's visual DB editor |

---

## 📝 License

This project is private and not currently open-sourced.

---

<p align="center">
  Built with ❤️ using Next.js, Gemini AI, Pinecone, and Inngest
</p>
