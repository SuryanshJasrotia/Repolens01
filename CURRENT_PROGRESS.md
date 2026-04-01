# 📊 RepoLens — Current Project Progress

## Overall Status: 🟡 Core Infrastructure Complete, Frontend Partial

---

## Feature Areas & Implementation Details

| # | Feature Area | Status | Implementation Details | Files Involved |
|---|---|---|---|---|
| **1** | **GitHub OAuth Login** | ✅ Done | Better Auth configured with GitHub social provider. Users click "Continue with GitHub" → redirected to GitHub consent → callback exchanges code for access token → User, Account, Session records created in PostgreSQL. Session cookie set in browser. | `src/lib/auth.ts`, `src/lib/auth-client.ts`, `src/app/api/auth/[...all]/route.ts`, `src/app/page.tsx` |
| **2** | **Session Management** | ✅ Done | Session stored in DB with expiry timestamp. Client-side `useSession()` hook verifies cookie on every page load. Dashboard layout acts as auth guard — redirects to login if no session. Logout clears session from DB + cookie. | `src/app/dashboard/layout.tsx`, `src/app/page.tsx`, `prisma/schema.prisma` (Session model) |
| **3** | **Database Schema** | ✅ Done | 6 models defined: User, Session, Account, Verification (auth tables) + Repository, PullRequest, Review (business tables). Relationships with cascade deletes. Composite unique key on PullRequest. JSON columns for issues/suggestions. | `prisma/schema.prisma` |
| **4** | **Prisma ORM Setup** | ✅ Done | PrismaClient configured with `@prisma/adapter-pg` for direct PostgreSQL connection via `pg` Pool. Singleton pattern using `globalThis` to prevent connection leaks during dev hot-reload. | `src/lib/prisma.ts`, `prisma/schema.prisma` |
| **5** | **Repository Listing (Dashboard)** | ✅ Done | Dashboard page fetches `/api/repositories` on mount. API route verifies session → retrieves user's GitHub OAuth token from Account table → calls GitHub API to list installations + repos → merges with local DB state (`isAiEnabled`) → returns combined JSON. Rendered as grid of RepoCard components. | `src/app/dashboard/page.tsx`, `src/app/api/repositories/route.ts`, `src/components/RepoCard.tsx` |
| **6** | **AI Toggle Per Repository** | ✅ Done | RepoCard has a Switch component. On toggle → POST to `/api/repositories/toggle` → upserts Repository record in DB with `isAiEnabled` flag. Toast notification on success/failure. Blue glow effect when enabled. | `src/components/RepoCard.tsx`, `src/app/api/repositories/toggle/route.ts` |
| **7** | **GitHub App Client** | ✅ Done | Octokit `App` class initialized with App ID + private key. `getInstallationOctokit()` helper creates installation-scoped clients with short-lived tokens for accessing repos and posting comments. | `src/lib/github.ts` |
| **8** | **Webhook Receiver** | ✅ Done | POST endpoint at `/api/webhooks/github`. Verifies HMAC-SHA256 signature using `@octokit/webhooks`. Filters for `pull_request` events with actions: `opened`, `synchronize`, `reopened`. Dispatches Inngest event with PR metadata. | `src/app/api/webhooks/github/route.ts` |
| **9** | **Inngest Setup** | ✅ Done | Inngest client created with ID `"pr-reviewer"`. Serving endpoint at `/api/inngest` registers both background functions. Handles GET/POST/PUT for Inngest's function discovery and execution protocol. | `src/inngest/client.ts`, `src/app/api/inngest/route.ts` |
| **10** | **Repository Indexing (Background Job)** | ✅ Done | `index-repository` Inngest function: fetches repo from DB → gets full file tree via GitHub API → filters code files (<100KB, known extensions) → processes in batches of 10 → fetches each file's content → chunks to 1500 chars → generates embeddings via Gemini → upserts vectors to Pinecone with metadata (repoId, filePath, content). | `src/inngest/functions/index_repository.ts`, `src/lib/github.ts`, `src/lib/gemini.ts`, `src/lib/pinecone.ts` |
| **11** | **PR Review Pipeline (Background Job)** | ✅ Done | `process-pull-request` Inngest function with 7 steps: (1) check repo exists + AI enabled, (2) upsert PR record as PROCESSING, (3) fetch raw diff from GitHub, (4) RAG retrieval — embed diff → query Pinecone for 5 similar chunks, (5) construct prompt with diff + context → send to Gemini 2.5 Pro → get structured JSON review, (6) save review to DB + mark PR COMPLETED, (7) post formatted markdown comment on GitHub PR. Error handler sets status to FAILED. | `src/inngest/functions/process_pull_request.ts`, all `src/lib/` files |
| **12** | **Gemini AI Integration** | ✅ Done | Google GenAI client initialized. Two helper functions: `generateEmbeddings()` using `text-embedding-004` model, `generateReview()` using `gemini-2.5-pro` with temp=0.2 and JSON response mode. | `src/lib/gemini.ts` |
| **13** | **Pinecone Vector DB** | ✅ Done | Pinecone client with singleton pattern. Index name configurable via env var (default: `"github-rag"`). Used for upserting code vectors during indexing and querying similar vectors during PR review (with repo-scoped filter). | `src/lib/pinecone.ts` |
| **14** | **Review Detail Page** | ✅ Done | Server Component at `/dashboard/reviews/[id]`. Directly queries Prisma for review + pullRequest + repository (nested include). Renders: summary (markdown), architectural impact (markdown), issues list (with severity badges: LOW/MEDIUM/HIGH), suggestions list. Back button to dashboard. | `src/app/dashboard/reviews/[id]/page.tsx` |
| **15** | **Dashboard Layout & Navbar** | ✅ Done | Sticky navbar with blur effect. Shows app logo (GitBranch icon), user avatar + name from session, sign-out button. Auth guard redirects unauthenticated users to login. | `src/app/dashboard/layout.tsx` |
| **16** | **Landing / Login Page** | ✅ Done | Centered card with glassmorphism effect (backdrop blur). Blue ambient glow background. "Continue with GitHub" button. Auto-redirect to dashboard if already logged in. Loading spinner while checking session. | `src/app/page.tsx` |
| **17** | **Root Layout & Theming** | ✅ Done | Dark theme (`className="dark"`), Inter font from Google Fonts, zinc-950 background, zinc-50 text. Global CSS loaded. | `src/app/layout.tsx`, `src/app/globals.css` |
| **18** | **UI Component Library** | ✅ Done | 10 shadcn/ui components installed: Button, Card, Badge, Dialog, Input, Label, Select, Skeleton, Switch, Sonner (toast). Styled with Tailwind CSS. | `src/components/ui/` (10 files) |
| **19** | **Auto-Trigger Indexing on Enable** | 🟡 Commented Out | Code exists in toggle route (line 47-50) but is commented out. The `inngest.send({ name: "app/repo.index" })` call needs to be uncommented and the event name needs to match `"repo.index"`. | `src/app/api/repositories/toggle/route.ts` |
| **20** | **Review History / List View** | ❌ Not Started | No page exists to list all reviews across repos. Users can only view a single review if they have the review ID. No navigation from dashboard to reviews. | — |
| **21** | **PR Status Display** | ❌ Not Started | PullRequest records track status (PENDING/PROCESSING/COMPLETED/FAILED) but there's no UI to display PR processing status or link to completed reviews. | — |
| **22** | **Error/Failure UI** | ❌ Not Started | Failed reviews set status to "FAILED" in DB but there's no user-facing notification or retry mechanism in the dashboard. | — |
| **23** | **Re-review / Manual Trigger** | ❌ Not Started | No button or API to manually trigger a re-review of a PR. Only webhook-triggered reviews are supported. | — |
| **24** | **Custom Review Rules** | ❌ Not Started | No way for users to customize what the AI focuses on (e.g., "check for SQL injection", "enforce naming conventions"). | — |
| **25** | **Rate Limiting** | ❌ Not Started | No rate limiting on API routes or webhook handler. Vulnerable to abuse or accidental flooding. | — |
| **26** | **Caching** | ❌ Not Started | No caching of GitHub API responses or Pinecone queries. Every dashboard load re-fetches from GitHub. | — |

---

## Summary Counts

| Status | Count | Percentage |
|---|---|---|
| ✅ Fully Implemented | 18 | 69% |
| 🟡 Partially Done | 1 | 4% |
| ❌ Not Started | 7 | 27% |
| **Total Features** | **26** | **100%** |

---

## Layer-by-Layer Progress

| Layer | What's Done | What's Missing |
|---|---|---|
| **Database** | Full schema with 6 models, Prisma ORM, singleton client, pg adapter | — |
| **Authentication** | Complete OAuth flow, session management, auth guards, logout | — |
| **GitHub Integration** | OAuth App (user login), GitHub App (bot access), webhook receiver, signature verification | Webhook retry handling |
| **AI / RAG Pipeline** | Gemini embeddings, Gemini review generation, Pinecone indexing, Pinecone retrieval, prompt engineering, JSON parsing with fallback | AST-based chunking, multi-file review |
| **Background Jobs** | Inngest client, 2 functions (index + review), step-based retry, event dispatch | Auto-trigger indexing on toggle (commented out) |
| **API Routes** | Auth catch-all, repo listing, repo toggle, webhook handler, Inngest endpoint | Review listing API, PR status API, manual re-review API |
| **Frontend Pages** | Login page, dashboard page, review detail page | Review list page, PR status page, settings page |
| **UI Components** | RepoCard, 10 shadcn components, dark theme, responsive layout | Review list component, status indicators, loading skeletons |
| **DevOps / Infra** | .env config, Prisma migrations | Rate limiting, caching, monitoring, CI/CD |
