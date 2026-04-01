# 📋 Project Q&A — Every Question You Could Be Asked

> This document covers **every possible question** someone might ask about this project — whether it's a college viva, interview, client demo, or your own revision. Each question has a clear, newbie-friendly answer.

---

## Table of Contents

- [Section 1: High-Level / "What Is This?" Questions](#section-1-high-level--what-is-this-questions)
- [Section 2: Architecture & Design Questions](#section-2-architecture--design-questions)
- [Section 3: Authentication Questions](#section-3-authentication-questions)
- [Section 4: GitHub Integration Questions](#section-4-github-integration-questions)
- [Section 5: RAG & AI Questions](#section-5-rag--ai-questions)
- [Section 6: Database Questions](#section-6-database-questions)
- [Section 7: Background Jobs (Inngest) Questions](#section-7-background-jobs-inngest-questions)
- [Section 8: Frontend / UI Questions](#section-8-frontend--ui-questions)
- [Section 9: API & Webhooks Questions](#section-9-api--webhooks-questions)
- [Section 10: Security Questions](#section-10-security-questions)
- [Section 11: Deployment & Scalability Questions](#section-11-deployment--scalability-questions)
- [Section 12: Code-Level / "Show Me The Line" Questions](#section-12-code-level--show-me-the-line-questions)
- [Section 13: "Why Did You Choose X?" Questions](#section-13-why-did-you-choose-x-questions)
- [Section 14: Edge Cases & Error Handling Questions](#section-14-edge-cases--error-handling-questions)
- [Section 15: Future Scope / What's Next Questions](#section-15-future-scope--whats-next-questions)

---

## Section 1: High-Level / "What Is This?" Questions

### Q1. What is this project about?
**A:** This is an AI-powered platform that automatically reviews GitHub Pull Requests. When someone opens a PR on a connected repository, our system fetches the code changes, uses RAG (Retrieval-Augmented Generation) to understand the codebase context, and then uses Google Gemini AI to generate a structured code review — which is saved in our database AND posted as a comment directly on the GitHub PR.

### Q2. What problem does this solve?
**A:** Manual code reviews are slow and inconsistent. Senior developers spend hours reviewing PRs. This platform automates that process by providing instant, context-aware reviews that catch bugs, suggest improvements, and analyze architectural impact — 24/7, without human bottlenecks.

### Q3. What makes this different from a simple linter or code checker?
**A:** Linters only check syntax and formatting rules. Our platform uses **RAG** — it first "learns" the entire codebase by indexing it into a vector database (Pinecone), and then when reviewing a PR, it retrieves the most relevant parts of the codebase to give the AI full context. So the AI can say things like "this change conflicts with the pattern in your utils.ts file" — something a linter can never do.

### Q4. Can you explain the project in one line?
**A:** An AI-powered code review bot that uses RAG (Retrieval-Augmented Generation) with Google Gemini and Pinecone to automatically review GitHub Pull Requests with full codebase context.

### Q5. What are the main features of this platform?
**A:**
1. GitHub OAuth login (sign in with your GitHub account)
2. View all repositories where our GitHub App is installed
3. Toggle AI review on/off per repository
4. Automatic repository indexing into a vector database
5. Automatic PR review when a PR is opened/updated/reopened
6. AI reviews with summary, issues (with severity), architectural impact, and suggestions
7. Reviews posted as comments directly on GitHub PRs
8. Review detail page in the dashboard to view past reviews

### Q6. Who is the target user?
**A:** Software development teams — especially small startups and open-source maintainers who don't have enough senior developers to review every pull request thoroughly.

---

## Section 2: Architecture & Design Questions

### Q7. What is the overall architecture of this project?
**A:** It's a **Next.js full-stack application** with:
- **Frontend**: React 19 pages (login, dashboard, review detail)
- **Backend API Routes**: Next.js API routes handling auth, repository management, webhooks, and Inngest
- **Background Processing**: Inngest for long-running tasks (indexing repos, processing PRs)
- **Database**: PostgreSQL via Prisma ORM
- **External Services**: GitHub API (Octokit), Google Gemini AI, Pinecone Vector DB

### Q8. Can you draw or explain the data flow?
**A:** The main flow is:
1. User logs in via GitHub OAuth → session stored in PostgreSQL
2. User enables AI on a repo → `isAiEnabled` flag saved in DB
3. Developer opens a PR → GitHub sends a webhook to our app
4. Webhook handler dispatches an Inngest event
5. Inngest function runs: fetch diff → embed diff → search Pinecone for context → send to Gemini → save review → post comment on GitHub

### Q9. Why did you use a monolithic architecture instead of microservices?
**A:** For this project's scale, a monolith is simpler and faster to develop. Next.js lets us put frontend, API, and background job definitions all in one codebase. If the project grows, the Inngest functions could easily be extracted into separate services since they're already event-driven and loosely coupled.

### Q10. How are the files organized?
**A:**
- `src/lib/` — Shared service clients (database, auth, GitHub, Gemini, Pinecone)
- `src/app/` — Next.js pages and API routes
- `src/app/api/` — Backend API endpoints
- `src/inngest/` — Background job definitions
- `src/components/` — Reusable React UI components
- `prisma/` — Database schema

### Q11. What design pattern do the `src/lib/` files follow?
**A:** They follow the **Singleton pattern**. Each file creates a single instance of an external service client (Prisma, Pinecone, etc.) and exports it. The `globalThis` pattern prevents multiple instances during development hot-reloads. Every other file in the app imports from `src/lib/` to access external services.

### Q12. What is the "separation of concerns" in this project?
**A:**
- `src/lib/` = **Infrastructure layer** (how to connect to services)
- `src/app/api/` = **Business logic layer** (what to do with requests)
- `src/inngest/functions/` = **Processing layer** (heavy background tasks)
- `src/app/` pages + `src/components/` = **Presentation layer** (what the user sees)

---

## Section 3: Authentication Questions

### Q13. How does authentication work in this project?
**A:** We use **Better Auth** with GitHub as a social OAuth provider. When a user clicks "Continue with GitHub," they're redirected to GitHub's consent page. After approval, GitHub sends back an authorization code. Better Auth exchanges it for an access token, creates/updates the `User`, `Account`, and `Session` records in our database, and sets a session cookie in the browser.

### Q14. What is Better Auth and why did you use it?
**A:** Better Auth is a modern, framework-agnostic authentication library for TypeScript. We chose it because:
- It has built-in Prisma adapter support
- It handles the entire OAuth flow (redirect, callback, token exchange) with minimal config
- It provides both server-side (`auth.api.getSession()`) and client-side (`authClient.useSession()`) APIs
- It manages sessions, tokens, and CSRF protection out of the box

### Q15. What is the difference between `auth.ts` and `auth-client.ts`?
**A:**
- `auth.ts` = **server-side** configuration. It defines the auth instance with database adapter and OAuth providers. Used in API routes to verify sessions directly.
- `auth-client.ts` = **client-side** (browser) configuration. It creates React hooks like `useSession()` and methods like `signIn.social()`. It communicates with `auth.ts` over HTTP (through `/api/auth/[...all]`).

### Q16. What is the `[...all]` catch-all route?
**A:** `src/app/api/auth/[...all]/route.ts` is a Next.js dynamic catch-all route. It matches ANY URL starting with `/api/auth/` — like `/api/auth/sign-in/social`, `/api/auth/callback/github`, `/api/auth/get-session`, etc. Better Auth handles routing internally based on the path.

### Q17. Where is the user's GitHub token stored?
**A:** In the `account` table in PostgreSQL. When Better Auth completes the OAuth flow, it stores the `accessToken` (and optionally `refreshToken`) in the Account record linked to the User. We later retrieve this token in `src/app/api/repositories/route.ts` to call GitHub APIs on behalf of the user.

### Q18. How is the session managed?
**A:** Better Auth creates a `Session` record in the database with a unique token. This token is sent to the browser as a cookie. On every request, the cookie is sent back, and Better Auth looks up the session in the database to verify the user's identity. Sessions have an `expiresAt` timestamp for automatic expiry.

### Q19. How is the dashboard protected from unauthorized access?
**A:** The `src/app/dashboard/layout.tsx` acts as an auth guard. It calls `authClient.useSession()` on mount. If the session is null or there's an error (and loading is done), it redirects to `/` (the login page). This runs before any dashboard content is rendered.

---

## Section 4: GitHub Integration Questions

### Q20. Why are there TWO different GitHub authentication methods?
**A:**
1. **GitHub OAuth App** (via Better Auth) — authenticates the **human user**. Used for login and to list the user's installations.
2. **GitHub App** (via Octokit `App`) — authenticates **our application**. Used for reading repository code, fetching PR diffs, and posting comments. These are two fundamentally different things in GitHub's ecosystem.

### Q21. What is a GitHub App vs an OAuth App?
**A:**
- **OAuth App**: Acts as the user. Uses the user's permissions. Good for "what repos does this person have?"
- **GitHub App**: Acts as a bot/application installed on repositories. Has its own permissions. Good for "read this repo's code and post a comment as our bot."

### Q22. What is an "installation" in GitHub App context?
**A:** When a user installs your GitHub App on their account or organization, GitHub creates an "installation." Each installation has a unique ID and covers specific repositories. Our app uses this installation ID to authenticate and access those repos.

### Q23. How does `getInstallationOctokit()` work?
**A:** It takes an installation ID, and the Octokit `App` class uses the GitHub App's private key to generate a short-lived JWT token, which it then exchanges for an installation-specific access token. This token can only access repos covered by that installation.

### Q24. How are repositories fetched in the dashboard?
**A:** The `/api/repositories` route:
1. Gets the user's personal OAuth token from the `Account` table
2. Uses it to call `listInstallationsForAuthenticatedUser()` — lists all GitHub App installations the user has access to
3. For each installation, calls `listInstallationReposForAuthenticatedUser()` — lists repos covered by that installation
4. Merges this GitHub data with our local database state (the `isAiEnabled` flag)

### Q25. What is a webhook and how is it used here?
**A:** A webhook is a way for one system to notify another when something happens. GitHub is configured to send an HTTP POST request to our `/api/webhooks/github` endpoint whenever a PR is opened, updated, or reopened on a repo where our GitHub App is installed. The webhook payload contains all the PR and repo details we need.

### Q26. How do you verify that a webhook actually came from GitHub?
**A:** We use `@octokit/webhooks`'s `verify()` method. GitHub signs each webhook payload with a secret (HMAC-SHA256). We configured this secret in the GitHub App settings and also store it as `GITHUB_WEBHOOK_SECRET` in our `.env`. The `verify()` function recomputes the signature and compares it — if it doesn't match, the request is rejected with a 401.

---

## Section 5: RAG & AI Questions

### Q27. What is RAG?
**A:** RAG stands for **Retrieval-Augmented Generation**. Instead of just sending a question to an AI, you first **retrieve** relevant information from a knowledge base, then **augment** the prompt with that information, and finally the AI **generates** a response with full context. This makes the AI's response much more accurate and relevant.

### Q28. How is RAG implemented in this project?
**A:** In three stages:
1. **Indexing**: Code files are split into 1500-char chunks → embedded into vectors using Gemini's `text-embedding-004` → stored in Pinecone with metadata (repo ID, file path, content)
2. **Retrieval**: When a PR comes in, the diff is also embedded → Pinecone is queried for the 5 most similar code chunks from the same repo
3. **Generation**: The PR diff + the 5 retrieved code chunks are sent together to Gemini 2.5 Pro, which generates a context-aware review

### Q29. What is a vector embedding?
**A:** It's a list of numbers (typically 768 values) that represents the "meaning" of a piece of text. Similar text produces similar numbers. For example, a function called `calculateTotal()` would have an embedding very close to another function called `computeSum()` because they're semantically similar, even though the words are different.

### Q30. Why Pinecone and not a regular database for embeddings?
**A:** Regular databases (like PostgreSQL) are built for exact matches — "find where id = 5." Pinecone is a **vector database** optimized for **similarity search** — "find me the 5 vectors most similar to this one." This similarity search is what makes RAG possible. Pinecone uses specialized algorithms (like HNSW) that can search millions of vectors in milliseconds.

### Q31. What embedding model do you use and why?
**A:** `text-embedding-004` from Google. It produces 768-dimensional embeddings and is optimized for semantic similarity tasks. We chose it because it's from the same provider (Google) as our text generation model, which simplifies API management and billing.

### Q32. What text generation model do you use?
**A:** `gemini-2.5-pro` — Google's most capable model for complex reasoning tasks. Code review requires understanding programming concepts, patterns, and architecture, which benefits from a high-capability model. We set `temperature: 0.2` for more deterministic, focused output (less creative randomness).

### Q33. Why is temperature set to 0.2?
**A:** Temperature controls randomness in AI output. A low temperature (0.2) makes the model more focused and deterministic — it picks the most likely response rather than exploring creative alternatives. For code reviews, we want consistent, reliable analysis, not creative writing.

### Q34. Why do you use `responseMimeType: "application/json"`?
**A:** This tells Gemini to return the response strictly as valid JSON. Without this, the model might wrap the JSON in markdown code blocks or add extra text. This makes parsing the response much more reliable.

### Q35. How do you handle it if Gemini doesn't return valid JSON?
**A:** In `process_pull_request.ts` (lines 119-124), there's a try-catch around `JSON.parse()`. First, it strips any markdown code block markers (` ```json ` and ` ``` `). If parsing still fails, it falls back to using the raw text as the summary and returns empty arrays for issues and suggestions.

### Q36. What is "chunking" and why do you chunk code files?
**A:** Chunking is splitting a large text into smaller pieces. We chunk code files to ~1500 characters because:
1. Embedding models have input size limits
2. Smaller chunks produce more focused embeddings — a whole file's embedding is too "averaged out"
3. When retrieved, smaller chunks give the AI more targeted context

### Q37. What's the limitation of the current chunking strategy?
**A:** The current strategy (`chunkText` function) does simple fixed-size slicing — it just cuts every 1500 characters regardless of code structure. A better approach would use AST (Abstract Syntax Tree) parsing to chunk at function/class boundaries, so you never split a function in the middle.

### Q38. How does the RAG retrieval filter by repository?
**A:** Each vector stored in Pinecone has a `metadata.repoId` field set to the GitHub repository ID. When querying, we pass a filter: `filter: { repoId: { $eq: repo.githubId } }`. This ensures we only retrieve code chunks from the same repository, not from all repositories.

### Q39. Why do you only embed the first 5000 characters of the diff?
**A:** Embedding models have input size limits. A large PR diff could be tens of thousands of characters. We take the first 5000 as a representative sample — it's enough to capture the "topic" of the PR for similarity search. The full diff is still sent to Gemini for the actual review.

### Q40. What does the AI review output look like?
**A:** A structured JSON with four fields:
```json
{
  "summary": "This PR implements user authentication...",
  "issues": [
    { "file": "src/auth.ts", "line": 15, "description": "Missing null check", "severity": "HIGH" }
  ],
  "architecturalImpact": "This change aligns with the existing auth pattern...",
  "suggestions": [
    { "file": "src/auth.ts", "description": "Consider adding rate limiting" }
  ]
}
```

---

## Section 6: Database Questions

### Q41. What database are you using?
**A:** PostgreSQL, accessed through Prisma ORM with the `@prisma/adapter-pg` (pg driver adapter).

### Q42. Why Prisma and not raw SQL queries?
**A:** Prisma provides:
- Type-safe database queries (catches errors at compile time)
- Auto-generated TypeScript types from the schema
- Easy migrations and schema syncing (`prisma db push`)
- A visual database explorer (`prisma studio`)
- An abstraction that works with multiple databases

### Q43. Why use the `@prisma/adapter-pg` instead of Prisma's default?
**A:** The pg adapter allows Prisma to use the `pg` npm package's connection pooling directly. This is particularly useful for serverless deployments where connection management is critical, and it gives more control over the PostgreSQL connection configuration.

### Q44. Explain each table in your database.
**A:**
| Table | Purpose |
|---|---|
| **User** | Stores user profiles (name, email, avatar from GitHub) |
| **Session** | Active login sessions with expiry timestamps |
| **Account** | Links users to their GitHub accounts; stores OAuth tokens |
| **Verification** | Used by Better Auth for email verification workflows |
| **Repository** | GitHub repos tracked by users; `isAiEnabled` controls AI review |
| **PullRequest** | PRs on tracked repos; has status lifecycle: PENDING → PROCESSING → COMPLETED/FAILED |
| **Review** | AI review outputs — summary, issues (JSON), architectural impact, suggestions (JSON) |

### Q45. What is the relationship between the tables?
**A:**
- `User` → has many `Sessions`, `Accounts`, `Repositories`
- `Repository` → belongs to `User`, has many `PullRequests`
- `PullRequest` → belongs to `Repository`, has many `Reviews`
- `Review` → belongs to `PullRequest`
- `Account` → belongs to `User` (stores the GitHub OAuth token)

### Q46. Why are `issues` and `suggestions` stored as JSON instead of separate tables?
**A:** They are always read and written together with the review. Creating separate `Issue` and `Suggestion` tables would add complexity (more joins, more migrations) with no real benefit since we never query issues independently. JSON columns in PostgreSQL support indexing if needed later.

### Q47. What does `@@map("user")` do in the schema?
**A:** It maps the Prisma model name `User` to the actual table name `user` in PostgreSQL. By default, Prisma would create a table called `User` (capitalized). Better Auth expects lowercase table names, so we use `@@map` to match.

### Q48. What is the composite unique key on PullRequest?
**A:** `@@unique([repositoryId, githubPrNumber])` means the combination of repository ID + PR number must be unique. A repo can have PR #42, and another repo can also have PR #42, but the same repo can't have two records for PR #42. This is used for the upsert in the PR processing function.

### Q49. What does `onDelete: Cascade` mean?
**A:** If a parent record is deleted, all related child records are automatically deleted too. For example, if a `User` is deleted, all their `Sessions`, `Accounts`, and `Repositories` are also deleted. And if a `Repository` is deleted, all its `PullRequests` (and their `Reviews`) are also deleted.

### Q50. What is the globalThis singleton pattern in prisma.ts?
**A:** In development, Next.js hot-reloads modules frequently, which would create a new `PrismaClient` (and a new database connection pool) each time. By storing the client on `globalThis` (which persists across module reloads), we reuse the same connection and avoid "too many connections" errors.

---

## Section 7: Background Jobs (Inngest) Questions

### Q51. What is Inngest?
**A:** Inngest is a background job/workflow platform. It lets you define functions that run in the background, triggered by events. Each function can have multiple steps, and each step is independently retryable — if step 3 fails, Inngest retries only step 3, not steps 1 and 2.

### Q52. Why do you need background jobs? Why not process everything in the webhook handler?
**A:** Webhook handlers have a **timeout limit** (typically 10-30 seconds). Our PR review process involves multiple API calls (GitHub, Gemini, Pinecone) that could take 30-60+ seconds. If we tried to do it all in the webhook handler, it would timeout and GitHub would mark the webhook as failed. Background jobs have no such time pressure.

### Q53. How does Inngest connect to our app?
**A:** Through `src/app/api/inngest/route.ts`. This creates an HTTP endpoint at `/api/inngest` that Inngest uses to:
1. **Discover** what functions exist (via `serve({ functions: [...] })`)
2. **Execute** function steps by calling this endpoint when events arrive
3. **Report** step results back

### Q54. What are the two Inngest functions?
**A:**
1. **`index-repository`** (event: `repo.index`) — Indexes an entire repository's code into Pinecone. Runs when a repo is first enabled.
2. **`process-pull-request`** (event: `github.pull_request`) — The full PR review pipeline. Runs when a PR webhook arrives.

### Q55. What is a "step" in Inngest?
**A:** A step is an atomic unit of work within a function. Each `step.run("name", async () => {...})` call is a checkpoint. If a step completes successfully, its result is cached. If a later step fails and the function retries, completed steps are skipped and their cached results are reused.

### Q56. How does the event system work?
**A:** It's a publish-subscribe pattern:
- **Publisher**: `inngest.send({ name: "github.pull_request", data: {...} })` — sends an event
- **Subscriber**: `inngest.createFunction({ event: "github.pull_request" }, ...)` — listens for that event
- The event name string is the link between them. When an event with a matching name is sent, the corresponding function runs.

### Q57. Why are files processed in batches of 10 during indexing?
**A:** To avoid overwhelming the GitHub API and Gemini API with too many concurrent requests. Processing 10 files at a time is a balance between speed and rate limit safety. Each batch is also a separate Inngest step, so if one batch fails, only that batch is retried.

---

## Section 8: Frontend / UI Questions

### Q58. What frontend framework are you using?
**A:** Next.js 16 with React 19. The app uses the App Router (`src/app/` directory structure) with both Server Components and Client Components.

### Q59. What is the difference between Server Components and Client Components in your app?
**A:**
- **Server Components** (default, no `"use client"`): Run only on the server. Can directly query the database. Example: `src/app/dashboard/reviews/[id]/page.tsx` calls `prisma.review.findUnique()` directly.
- **Client Components** (`"use client"` at top): Run in the browser. Can use React hooks (useState, useEffect) and browser APIs. Example: `src/app/page.tsx` uses `authClient.useSession()`.

### Q60. What UI library are you using?
**A:** shadcn/ui — a collection of accessible, customizable React components built on Radix UI primitives. Components like Button, Card, Switch, Badge, Dialog etc. are in `src/components/ui/`. They're styled with Tailwind CSS.

### Q61. How does the repo toggle switch work visually?
**A:** The `RepoCard` component uses shadcn's `Switch` component. When toggled:
1. The switch shows a loading spinner (Loader2 icon)
2. An API call is made to `/api/repositories/toggle`
3. On success: the switch turns blue, the card gets a subtle blue glow, and a toast notification appears
4. On failure: an error toast appears and the switch reverts

### Q62. How is the dashboard protected on the frontend?
**A:** `dashboard/layout.tsx` wraps all dashboard pages. It uses `authClient.useSession()` — if no session is found after loading, it redirects to `/`. While loading, it shows a centered spinner. If the session is null, it returns `null` (renders nothing).

### Q63. What is `react-markdown` used for?
**A:** In the review detail page (`reviews/[id]/page.tsx`), the AI review's summary, architectural impact, and suggestions may contain markdown formatting. `react-markdown` renders this markdown as proper HTML — bold text, code blocks, lists, etc.

---

## Section 9: API & Webhooks Questions

### Q64. List all the API routes and what they do.
**A:**
| Route | Method | Purpose |
|---|---|---|
| `/api/auth/[...all]` | GET/POST | Better Auth catch-all — login, logout, session |
| `/api/repositories` | GET | Fetch user's repos from GitHub + merge with DB state |
| `/api/repositories/toggle` | POST | Enable/disable AI review for a repo |
| `/api/webhooks/github` | POST | Receive PR events from GitHub webhooks |
| `/api/inngest` | GET/POST/PUT | Inngest function serving endpoint |

### Q65. How do the API routes verify the user is logged in?
**A:** API routes use `auth.api.getSession({ headers: req.headers })`. This reads the session cookie from the request headers, looks up the session in the database, and returns the user info. If no valid session exists, the route returns a 401 Unauthorized response.

### Q66. What is the difference between how the webhook route and other API routes authenticate?
**A:** Normal API routes authenticate the **user** via session cookies. The webhook route authenticates **GitHub** via HMAC signature verification — it doesn't have a user session because GitHub (not a browser) is sending the request.

### Q67. Why does the repositories API use upsert?
**A:** The first time a user toggles a repo, it doesn't exist in our `repository` table yet (WIRE 3 only reads from GitHub, it doesn't save to our DB). The `upsert` creates the record if it doesn't exist, or updates it if it does. This is simpler than checking "does it exist?" then deciding between insert and update.

---

## Section 10: Security Questions

### Q68. How do you prevent unauthorized API access?
**A:** Every API route (except the webhook) checks for a valid session using `auth.api.getSession()`. Without a valid session cookie, the route returns 401. The webhook route uses HMAC signature verification instead.

### Q69. How do you prevent fake webhook requests?
**A:** GitHub signs every webhook payload using HMAC-SHA256 with a shared secret. We verify this signature using `@octokit/webhooks`. If someone sends a fake POST to our webhook URL without knowing the secret, the signature won't match and the request gets rejected.

### Q70. Are the API keys and secrets exposed to the browser?
**A:** No. All API keys (`GEMINI_API_KEY`, `PINECONE_API_KEY`, `GITHUB_APP_PRIVATE_KEY`, etc.) are server-side environment variables. They're only accessible in API routes and server components. The only client-side env var is `NEXT_PUBLIC_APP_URL`, which is just the app's URL (not a secret).

### Q71. How is the GitHub access token protected?
**A:** The user's GitHub OAuth token is stored in the `account` table in PostgreSQL, which is only accessible from server-side code. It's never sent to the browser. When the dashboard needs repo data, the browser calls `/api/repositories`, and the server-side route uses the stored token internally.

### Q72. What happens if someone tries to toggle AI on a repo they don't own?
**A:** The toggle API route gets the `user.id` from the session and passes it when creating a new repository record. However, the current implementation doesn't explicitly verify that the user has access to the GitHub repo being toggled — this is an area for improvement. The mitigation is that the repo data comes from the dashboard, which only shows repos the user actually has access to via GitHub's API.

---

## Section 11: Deployment & Scalability Questions

### Q73. How would you deploy this application?
**A:** On **Vercel** (which is built for Next.js) or any Node.js hosting platform:
1. Connect the GitHub repo to Vercel
2. Set all environment variables in the Vercel dashboard
3. Vercel automatically builds and deploys on every push
4. Set up the Inngest cloud integration (or self-host Inngest)
5. Configure the GitHub App's webhook URL to point to the deployed app

### Q74. How does this handle high traffic (many PRs at once)?
**A:** Inngest handles this naturally. Each PR triggers an independent background job. Inngest manages concurrency, queuing, and retries. If 100 PRs come in at once, Inngest queues them and processes them with controlled concurrency, preventing API rate limit issues.

### Q75. What happens if the Gemini API is down?
**A:** The Inngest step that calls Gemini would fail. Inngest automatically retries failed steps with exponential backoff. If it keeps failing, the PR status is set to "FAILED" (by the error handler in `process_pull_request.ts`). The user can see the failed status in the dashboard.

### Q76. What are the rate limit concerns?
**A:**
- **GitHub API**: 5000 requests/hour per installation. Batching in the indexing function helps.
- **Gemini API**: Depends on the pricing tier. The indexing function could hit limits on large repos.
- **Pinecone**: Depends on the plan. Free tier allows 100 upserts/second.

### Q77. How would you scale the database?
**A:** PostgreSQL scales well with:
- **Connection pooling**: Already using `pg.Pool` in `prisma.ts`
- **Read replicas**: For read-heavy review queries
- **Managed services**: Neon, Supabase, or RDS handle scaling automatically
- **Indexing**: Adding database indexes on frequently queried columns (e.g., `githubId`, `userId`)

---

## Section 12: Code-Level / "Show Me The Line" Questions

### Q78. Show me where the user session is verified in an API route.
**A:** `src/app/api/repositories/route.ts`, line 8:
```typescript
const sessionResponse = await auth.api.getSession({ headers: req.headers });
```

### Q79. Show me where the webhook signature is verified.
**A:** `src/app/api/webhooks/github/route.ts`, line 17:
```typescript
const isVerified = await webhooks.verify(bodyText, signature);
```

### Q80. Show me where RAG retrieval happens.
**A:** `src/inngest/functions/process_pull_request.ts`, lines 75-89 (the `rag-retrieval` step):
```typescript
const diffEmbedding = await generateEmbeddings([diffText.slice(0, 5000)]);
const queryResponse = await index.query({
  vector: diffEmbedding[0],
  topK: 5,
  filter: { repoId: { $eq: repo.githubId } }
});
```

### Q81. Show me where the AI review is generated.
**A:** `src/inngest/functions/process_pull_request.ts`, lines 92-117 (the `gemini-review` step). The prompt is constructed with repository context + diff, then passed to `generateReview(prompt)` which calls Gemini 2.5 Pro.

### Q82. Show me where the review is posted to GitHub.
**A:** `src/inngest/functions/process_pull_request.ts`, lines 141-164 (the `post-github-comment` step):
```typescript
await octokit.rest.issues.createComment({
  owner, repo: repoName, issue_number: pullNumber, body: commentBody
});
```

### Q83. Show me the database singleton pattern.
**A:** `src/lib/prisma.ts`, lines 10-14:
```typescript
const globalForPrisma = globalThis as unknown as { prisma: PrismaClient };
export const prisma = globalForPrisma.prisma || new PrismaClient({ adapter });
if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
```

---

## Section 13: "Why Did You Choose X?" Questions

### Q84. Why Next.js instead of React + Express?
**A:** Next.js gives us API routes, server components, file-based routing, and frontend — all in one framework. With React + Express, we'd need to manage two separate projects, deal with CORS, and set up deployment separately. Next.js simplifies everything.

### Q85. Why Better Auth instead of NextAuth/Auth.js?
**A:** Better Auth is more flexible, framework-agnostic, and has a cleaner API. It works well with Prisma directly through its adapter system and provides both server and client SDKs. It's also lighter and gives more control over the auth flow.

### Q86. Why Inngest instead of a simple queue (Redis/BullMQ)?
**A:** Inngest provides:
- **Step functions** with automatic retry per step (not per entire function)
- **Built-in event system** (no need for a separate event bus)
- **Zero infrastructure** to manage (no Redis server needed)
- **Dev server** for local testing
- **Dashboard** for monitoring

A simple queue would require setting up Redis, managing workers, implementing retries and logging ourselves.

### Q87. Why Pinecone instead of pgvector?
**A:** While pgvector (PostgreSQL extension) would work, Pinecone:
- Is purpose-built for vector search with optimized algorithms
- Scales independently from our main database
- Has built-in metadata filtering (by repoId)
- Requires zero infrastructure management
- For a production system with millions of vectors, Pinecone performs better

### Q88. Why Google Gemini instead of OpenAI?
**A:** Gemini offers:
- Both embedding and text generation in one API (simpler billing)
- The `gemini-2.5-pro` model has strong code understanding capabilities
- Structured JSON output mode (`responseMimeType: "application/json"`)
- Competitive pricing
- (This is a preference — OpenAI would work equally well)

### Q89. Why Tailwind CSS?
**A:** Utility-first CSS means we write styles directly in JSX without switching between files. With shadcn/ui, we get pre-built components that use Tailwind, giving a professional dark-theme look with minimal custom CSS.

### Q90. Why PostgreSQL instead of MongoDB?
**A:** Our data has strong relationships (User → Repositories → PullRequests → Reviews). PostgreSQL excels at relational data with ACID transactions. It also supports JSON columns (for issues/suggestions), giving us the best of both worlds. Prisma's type-safe queries work exceptionally well with PostgreSQL.

---

## Section 14: Edge Cases & Error Handling Questions

### Q91. What happens if the same PR is updated multiple times?
**A:** The `upsert` in the `record-pr` step handles this. It uses the composite key `(repositoryId, githubPrNumber)`. If the PR already exists, it updates the `headSha` and resets status to "PROCESSING." A new review is created each time (not overwriting the old one), so you can see review history.

### Q92. What happens if a file in the repo is too large?
**A:** The indexing function filters out files larger than 100KB (`file.size < 100000`). These are likely binary files, generated files, or data files that wouldn't be useful for code review.

### Q93. What happens if Pinecone has no indexed data for a repo?
**A:** The RAG retrieval step returns an empty array. The AI review still works — it just won't have codebase context. The review will be based solely on the diff, similar to a regular AI review without RAG.

### Q94. What happens if the webhook is for a repo that's not in our database?
**A:** The `fetch-repo` step in `process_pull_request.ts` queries our database for the repo. If not found (`!repo`), the function returns early with `{ skipped: true, reason: "Repository not tracked or AI disabled" }`.

### Q95. What if Gemini returns a malformed response?
**A:** There's a try-catch around `JSON.parse()` on line 120-124. If parsing fails, it falls back to treating the raw response as the summary and uses empty arrays for issues and suggestions. The review still gets saved and posted, just with less structure.

### Q96. What if the GitHub comment post fails?
**A:** The entire try-catch block (lines 51-174) catches the error, sets the PR status to "FAILED," and returns `{ success: false, error: e.message }`. The review is still saved in the database from the previous step — only the GitHub comment posting failed.

---

## Section 15: Future Scope / What's Next Questions

### Q97. What features would you add next?
**A:**
1. **Review dashboard improvements** — List all reviews, filter by repo, search by PR number
2. **Re-review button** — Manually trigger a re-review from the dashboard
3. **Custom review rules** — Let teams configure what the AI should focus on (e.g., "always check for SQL injection")
4. **Review quality feedback** — Thumbs up/down on reviews to improve prompts over time
5. **Multi-language support** — Optimize chunking for different programming languages using AST parsing
6. **Slack/Discord notifications** — Alert teams when a review is completed
7. **Cost tracking** — Track Gemini API usage and costs per repository
8. **Rate limiting** — Prevent abuse by limiting reviews per repo per day

### Q98. How would you improve the chunking strategy?
**A:** Replace the simple fixed-size chunking with AST-based chunking:
- Parse code files into Abstract Syntax Trees
- Chunk at function, class, and module boundaries
- Include surrounding context (imports, type definitions) in each chunk
- This ensures no function is split in the middle and each chunk is semantically complete

### Q99. How would you handle very large PRs?
**A:** Current limitation: very large diffs might exceed Gemini's context window. Solutions:
- Split the diff by file and review each file separately
- Summarize each file's review, then generate an overall summary
- Prioritize files with the most changes
- Skip generated/lockfile changes automatically

### Q100. How would you add support for multiple AI providers?
**A:** Create an abstraction layer in `src/lib/`:
```typescript
interface AIProvider {
  generateEmbeddings(texts: string[]): Promise<number[][]>;
  generateReview(prompt: string): Promise<string>;
}
```
Implement this for Gemini, OpenAI, Claude, etc. Let users choose their preferred provider in the dashboard.

### Q101. How would you monetize this?
**A:**
- **Free tier**: 3 repos, 50 reviews/month
- **Pro tier**: Unlimited repos, unlimited reviews, priority processing
- **Enterprise**: Self-hosted option, custom AI models, SSO, audit logs
- **Usage-based**: Charge per review or per repository indexed

### Q102. What are the current limitations of this project?
**A:**
1. No re-review mechanism from the UI
2. Simple text chunking (not AST-based)
3. No review history/comparison view
4. No custom review rules per repo
5. Repository indexing isn't automatically triggered on toggle (the code is commented out)
6. No explicit authorization check in the toggle endpoint (relies on frontend filtering)
7. No rate limiting on API routes
8. No caching of GitHub API responses

---

> 💡 **Tip:** If presenting this project, start with Q1-Q5 (what it is), then jump to Q28 (how RAG works) — that's the most impressive part. Follow with Q55-Q56 (Inngest steps) to show you understand distributed systems. End with Q97-Q98 (future scope) to show you're thinking ahead.
