# 🔌 How Everything Connects — The Complete Wiring Guide

> This document explains **exactly** how every file in the project talks to every other file.
> Think of it like tracing the wires behind a wall — you'll see where each wire starts, where it goes, and what plug it connects to.

---

## Table of Contents

- [The 6 Library Files (The Shared Plugs)](#-the-6-library-files-the-shared-plugs)
- [Connection Map: Who Imports Who](#-connection-map-who-imports-who)
- [WIRE 1: Login Flow — From Button Click to Database](#-wire-1-login-flow--from-button-click-to-database)
- [WIRE 2: Session Checking — How Pages Know You're Logged In](#-wire-2-session-checking--how-pages-know-youre-logged-in)
- [WIRE 3: Fetching Repositories — Dashboard to GitHub and Back](#-wire-3-fetching-repositories--dashboard-to-github-and-back)
- [WIRE 4: Toggle AI Review — Switch Flip to Database Save](#-wire-4-toggle-ai-review--switch-flip-to-database-save)
- [WIRE 5: Webhook Arrival — GitHub Notifies Our App](#-wire-5-webhook-arrival--github-notifies-our-app)
- [WIRE 6: Repository Indexing — Code to Vectors](#-wire-6-repository-indexing--code-to-vectors)
- [WIRE 7: PR Review Pipeline — The Main Brain](#-wire-7-pr-review-pipeline--the-main-brain)
- [WIRE 8: Viewing a Review — Database to Screen](#-wire-8-viewing-a-review--database-to-screen)
- [The Two GitHub Authentication Systems](#-the-two-github-authentication-systems)
- [The Singleton Pattern — Why globalThis?](#-the-singleton-pattern--why-globalthis)
- [Complete Data Flow Diagram](#-complete-data-flow-diagram)

---

## 🔧 The 6 Library Files (The Shared Plugs)

Everything starts in `src/lib/`. These 6 files are the **shared connections** that the rest of the app plugs into. Nothing in the app talks to an external service directly — it always goes through one of these files first.

### 1. `src/lib/prisma.ts` — The Database Connection

```
DATABASE_URL (env var)  →  pg Pool  →  PrismaPg adapter  →  PrismaClient  →  exported as `prisma`
```

**What it does:** Creates a single connection to PostgreSQL. Every file that needs to read or write to the database imports `prisma` from here.

**The code flow, line by line:**
```typescript
// Step 1: Read the database URL from environment variables
const connectionString = process.env.DATABASE_URL;

// Step 2: Create a raw PostgreSQL connection pool (using the `pg` npm package)
const pool = new Pool({ connectionString });

// Step 3: Wrap that pool in Prisma's PostgreSQL adapter
const adapter = new PrismaPg(pool);

// Step 4: Create the Prisma client using that adapter
export const prisma = globalForPrisma.prisma || new PrismaClient({ adapter });
```

**Who imports this:**
- `src/lib/auth.ts` → so Better Auth can store users/sessions in the database
- `src/app/api/repositories/route.ts` → to look up user's account & repos
- `src/app/api/repositories/toggle/route.ts` → to save repo toggle state
- `src/inngest/functions/index_repository.ts` → to look up repo details
- `src/inngest/functions/process_pull_request.ts` → to read/write PRs and reviews
- `src/app/dashboard/reviews/[id]/page.tsx` → to fetch a review for display

---

### 2. `src/lib/auth.ts` — The Server-Side Auth Config

```
prisma (from lib/prisma)  +  GITHUB_CLIENT_ID/SECRET (env vars)  →  betterAuth()  →  exported as `auth`
```

**What it does:** Configures Better Auth on the **server side**. It tells Better Auth:
- "Use Prisma + PostgreSQL to store user data" (via `prismaAdapter(prisma)`)
- "Support GitHub as a login method" (via `socialProviders.github`)

**The code flow:**
```typescript
// Connects TWO things together: the database adapter + GitHub OAuth credentials
export const auth = betterAuth({
  database: prismaAdapter(prisma, { provider: "postgresql" }),  // ← plug into prisma.ts
  socialProviders: {
    github: {
      clientId: process.env.GITHUB_CLIENT_ID,      // ← plug into env var
      clientSecret: process.env.GITHUB_CLIENT_SECRET, // ← plug into env var
    },
  },
});
```

**Who imports this:**
- `src/app/api/auth/[...all]/route.ts` → to create the auth API endpoints
- `src/app/api/repositories/route.ts` → to verify user session (`auth.api.getSession()`)
- `src/app/api/repositories/toggle/route.ts` → to verify user session

---

### 3. `src/lib/auth-client.ts` — The Browser-Side Auth Client

```
NEXT_PUBLIC_APP_URL (env var)  →  createAuthClient()  →  exported as `authClient`
```

**What it does:** Creates an auth client for **React components** (browser-side). This client knows how to call the auth API endpoints created above.

**The code flow:**
```typescript
// Tells the client where the auth server lives
export const authClient = createAuthClient({
    baseURL: process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"
    // ↑ this means: "send auth requests to http://localhost:3000/api/auth/..."
})
```

**Who imports this:**
- `src/app/page.tsx` → for `authClient.useSession()` and `authClient.signIn.social()`
- `src/app/dashboard/layout.tsx` → for `authClient.useSession()` and `authClient.signOut()`

**THE KEY CONNECTION:** `auth-client.ts` (browser) talks to `auth.ts` (server) through HTTP. When you call `authClient.signIn.social()`, it makes a request to `/api/auth/...` which is handled by `auth` from `auth.ts`.

---

### 4. `src/lib/github.ts` — The GitHub App Client

```
GITHUB_APP_ID + GITHUB_APP_PRIVATE_KEY (env vars)  →  new App()  →  exported as `githubApp`
```

**What it does:** Creates a GitHub App client. This is different from user OAuth — this lets our **app itself** act on repositories (read code, post comments) using installation-level access.

**The code flow:**
```typescript
// Step 1: Initialize the GitHub App with its credentials
export const githubApp = new App({
  appId: process.env.GITHUB_APP_ID,
  privateKey: process.env.GITHUB_APP_PRIVATE_KEY,
});

// Step 2: Helper function — given an installation ID, get an Octokit client for that installation
export async function getInstallationOctokit(installationId: number) {
  return await githubApp.getInstallationOctokit(installationId);
  // ↑ This creates a short-lived token scoped to that specific installation
}
```

**Who imports this:**
- `src/inngest/functions/index_repository.ts` → to fetch repo file tree and file contents
- `src/inngest/functions/process_pull_request.ts` → to fetch PR diff and post comments

**NOT imported by:** `src/app/api/repositories/route.ts` — that file uses the **user's personal OAuth token** instead (see the "Two GitHub Auth Systems" section below).

---

### 5. `src/lib/gemini.ts` — The AI Brain

```
GEMINI_API_KEY (env var)  →  new GoogleGenAI()  →  exported as `gemini`
                           also exports: generateEmbeddings() and generateReview()
```

**What it does:** Wraps Google's Gemini AI with two helper functions:

```typescript
// Function 1: Turn text into numbers (vectors) for similarity search
export async function generateEmbeddings(texts: string[]) {
  // Uses model: "text-embedding-004"
  // Input: array of text strings
  // Output: array of number arrays (each ~768 numbers)
  const response = await gemini.models.embedContent({ model: EMBEDDING_MODEL, contents: texts });
  return response.embeddings?.map(e => e.values) || [];
}

// Function 2: Ask Gemini to write a code review
export async function generateReview(prompt: string) {
  // Uses model: "gemini-2.5-pro"
  // Input: a big prompt string (diff + context)
  // Output: JSON string with the review
  const response = await gemini.models.generateContent({
    model: TEXT_MODEL,
    contents: prompt,
    config: { temperature: 0.2, responseMimeType: "application/json" }
    //        ↑ low temperature = more focused, less creative
  });
  return response.text;
}
```

**Who imports this:**
- `src/inngest/functions/index_repository.ts` → calls `generateEmbeddings()` to vectorize code files
- `src/inngest/functions/process_pull_request.ts` → calls `generateEmbeddings()` to vectorize the diff, then `generateReview()` to get the AI review

---

### 6. `src/lib/pinecone.ts` — The Vector Memory

```
PINECONE_API_KEY (env var)  →  new Pinecone()  →  exported as `pinecone`
PINECONE_INDEX_NAME (env var)  →  exported as `indexName`
```

**What it does:** Connects to Pinecone, a database that stores and searches vectors (lists of numbers). This is the "memory" that makes RAG work.

**Who imports this:**
- `src/inngest/functions/index_repository.ts` → calls `pinecone.index(indexName).upsert()` to store code vectors
- `src/inngest/functions/process_pull_request.ts` → calls `pinecone.index(indexName).query()` to search for related code

---

## 🗺 Connection Map: Who Imports Who

```
                                ┌─────────────────────────────────────────────┐
                                │              src/lib/ (The Plugs)           │
                                │                                             │
                                │   prisma.ts ─────┐                          │
                                │   auth.ts ────────┤  (uses prisma.ts)       │
                                │   auth-client.ts  │  (talks to auth.ts      │
                                │                   │   via HTTP)             │
                                │   github.ts       │                          │
                                │   gemini.ts       │                          │
                                │   pinecone.ts     │                          │
                                └─────────┬─────────┘                          
                                          │                                    
                    ┌─────────────────────┼──────────────────────┐             
                    │                     │                      │             
                    ▼                     ▼                      ▼             
        ┌───────────────────┐  ┌──────────────────┐  ┌───────────────────────┐
        │    PAGES          │  │    API ROUTES     │  │   INNGEST FUNCTIONS   │
        │                   │  │                   │  │                       │
        │  page.tsx         │  │  auth/[...all]/   │  │  index_repository.ts  │
        │   └─ auth-client  │  │   └─ auth         │  │   ├─ prisma           │
        │                   │  │                   │  │   ├─ github            │
        │  dashboard/       │  │  repositories/    │  │   ├─ gemini            │
        │   layout.tsx      │  │   └─ auth, prisma │  │   └─ pinecone          │
        │   └─ auth-client  │  │                   │  │                       │
        │                   │  │  repositories/    │  │  process_pull_        │
        │   page.tsx        │  │   toggle/         │  │   request.ts          │
        │   └─ (fetch call) │  │   └─ auth, prisma │  │   ├─ prisma           │
        │                   │  │                   │  │   ├─ github            │
        │  reviews/[id]/    │  │  webhooks/github/ │  │   ├─ gemini            │
        │   page.tsx        │  │   └─ inngest      │  │   └─ pinecone          │
        │   └─ prisma       │  │       client      │  │                       │
        │                   │  │                   │  │  (both import from     │
        │                   │  │  inngest/         │  │   inngest/client.ts)   │
        │                   │  │   └─ inngest      │  │                       │
        │                   │  │     client +      │  │                       │
        │                   │  │     both functions│  │                       │
        └───────────────────┘  └──────────────────┘  └───────────────────────┘
```

---

## ⚡ WIRE 1: Login Flow — From Button Click to Database

Here's the exact chain of what happens when someone clicks "Continue with GitHub":

```
STEP 1 — USER CLICKS BUTTON
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

📄 File: src/app/page.tsx  (line 21)

    const handleLogin = async () => {
      await authClient.signIn.social({     ← calls auth-client.ts
        provider: "github",
        callbackURL: "/dashboard",
      });
    };

    What happens: authClient (from auth-client.ts) makes an HTTP request to:
    → POST http://localhost:3000/api/auth/sign-in/social


STEP 2 — AUTH API CATCHES THE REQUEST
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

📄 File: src/app/api/auth/[...all]/route.ts  (line 4)

    export const { GET, POST } = toNextJsHandler(auth);
                                                  ↑
                                          from src/lib/auth.ts

    What happens: The "[...all]" is a Next.js catch-all route. This means
    ANY URL starting with /api/auth/ is handled here. Better Auth looks at the
    specific path (/sign-in/social) and knows: "this is a social login request."

    It reads the "github" provider config from auth.ts:
    → clientId: process.env.GITHUB_CLIENT_ID
    → clientSecret: process.env.GITHUB_CLIENT_SECRET

    Then REDIRECTS the user's browser to:
    → https://github.com/login/oauth/authorize?client_id=...&scope=...


STEP 3 — USER APPROVES ON GITHUB
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

    The user sees GitHub's permission page. They click "Authorize."
    GitHub redirects back to:
    → http://localhost:3000/api/auth/callback/github?code=abc123


STEP 4 — BETTER AUTH HANDLES THE CALLBACK
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

📄 File: src/app/api/auth/[...all]/route.ts  (same catch-all route)

    Better Auth automatically:
    1. Exchanges the "code" for an access_token by calling GitHub's API
    2. Fetches the user's profile (name, email, avatar) from GitHub
    3. WRITES to the database via prisma (connected through auth.ts → prisma.ts):

📄 File: prisma/schema.prisma — the tables Better Auth writes to:

    Table: user
    ┌──────────────────────────────────────────────────┐
    │ id: "uuid-123"                                   │
    │ name: "Suryansh Jasrotia"                        │
    │ email: "suryansh@example.com"                    │
    │ image: "https://avatars.githubusercontent.com/..." │
    │ emailVerified: true                              │
    └──────────────────────────────────────────────────┘

    Table: account
    ┌──────────────────────────────────────────────────┐
    │ userId: "uuid-123"  (links to user above)        │
    │ providerId: "github"                             │
    │ accountId: "12345678"  (GitHub user ID)           │
    │ accessToken: "gho_xxxx..."  (GitHub OAuth token)  │
    │ refreshToken: "ghr_xxxx..."                       │
    │ scope: "read:user,repo"                          │
    └──────────────────────────────────────────────────┘

    Table: session
    ┌──────────────────────────────────────────────────┐
    │ userId: "uuid-123"                               │
    │ token: "random-session-token"                    │
    │ expiresAt: 2026-05-01                            │
    │ ipAddress: "192.168.1.1"                         │
    │ userAgent: "Mozilla/5.0..."                      │
    └──────────────────────────────────────────────────┘

    4. Sets a cookie in the browser with the session token
    5. Redirects to /dashboard (the callbackURL we specified)


STEP 5 — DASHBOARD LOADS
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

📄 File: src/app/dashboard/layout.tsx  (line 11)

    const { data: session, isPending: loading, error } = authClient.useSession();

    What happens: authClient sends a request to /api/auth/get-session
    with the cookie. Better Auth reads the session token from the cookie,
    looks it up in the session table, finds the user, and returns the session data.
```

**The complete wire:**
```
page.tsx → authClient (auth-client.ts) → HTTP → [...all]/route.ts → auth (auth.ts)
→ prismaAdapter → prisma (prisma.ts) → PostgreSQL database
→ GitHub OAuth API → back to [...all]/route.ts → cookie → browser
→ dashboard/layout.tsx → authClient.useSession() → HTTP → [...all]/route.ts → auth.ts → prisma → DB
```

---

## ⚡ WIRE 2: Session Checking — How Pages Know You're Logged In

Two different patterns are used depending on where you are:

### Pattern A: Client-side pages (browser React components)

```
📄 src/app/page.tsx (line 12):
    const { data: session, isPending: loading } = authClient.useSession();
    //                                             ↑
    //                                    from src/lib/auth-client.ts

📄 src/app/dashboard/layout.tsx (line 11):
    const { data: session, isPending: loading, error } = authClient.useSession();

    How it works:
    authClient.useSession()
        → makes a GET request to /api/auth/get-session
        → sends the browser cookie automatically
        → [...all]/route.ts handles it
        → auth (auth.ts) reads cookie, queries session table via prisma
        → returns { user: {...}, session: {...} } or null
```

### Pattern B: API routes (server-side verification)

```
📄 src/app/api/repositories/route.ts (line 8):
    const sessionResponse = await auth.api.getSession({ headers: req.headers });
    //                             ↑
    //                    from src/lib/auth.ts (directly, no HTTP needed!)

📄 src/app/api/repositories/toggle/route.ts (line 7):
    const sessionResponse = await auth.api.getSession({ headers: req.headers });

    How it works:
    auth.api.getSession({ headers })
        → reads the cookie from the request headers
        → directly queries the database via prisma (no HTTP call needed, it's already server-side!)
        → returns { user, session } or null
```

**KEY DIFFERENCE:** Client components call auth over HTTP (through `authClient`). Server-side API routes call auth directly in-memory (through `auth.api`). Same database, same session — different paths.

---

## ⚡ WIRE 3: Fetching Repositories — Dashboard to GitHub and Back

```
STEP 1 — DASHBOARD CALLS THE API
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

📄 File: src/app/dashboard/page.tsx  (line 18)

    const res = await fetch("/api/repositories");
    //                       ↑
    //              This hits src/app/api/repositories/route.ts


STEP 2 — API VERIFIES THE USER
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

📄 File: src/app/api/repositories/route.ts  (lines 8-11)

    const sessionResponse = await auth.api.getSession({ headers: req.headers });
    //                             ↑ from auth.ts → which uses prisma.ts → which queries PostgreSQL

    If no session → return 401 Unauthorized (stop here)


STEP 3 — API FINDS THE USER'S GITHUB TOKEN
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

📄 File: src/app/api/repositories/route.ts  (lines 15-17)

    const account = await prisma.account.findFirst({
      where: { userId: user.id, providerId: "github" },
    //         ↑ finds the Account row that was created during login (WIRE 1, Step 4)
    });

    The accessToken stored in that Account row is THE USER'S personal GitHub token.


STEP 4 — API CALLS GITHUB WITH THE USER'S TOKEN
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

📄 File: src/app/api/repositories/route.ts  (lines 23-43)

    const octokit = new Octokit({ auth: account.accessToken });
    //                                  ↑ uses the user's personal token (NOT the GitHub App!)

    // Step A: List all GitHub App installations this user has access to
    const installationsResponse = await octokit.rest.apps.listInstallationsForAuthenticatedUser();

    // Step B: For each installation, list the repos it covers
    for (const installation of installations) {
      const reposResponse = await octokit.rest.apps.listInstallationReposForAuthenticatedUser({
        installation_id: installation.id,
      });
      // ↑ This is a special GitHub API that shows repos where BOTH:
      //   - the user has access AND
      //   - the GitHub App is installed
    }


STEP 5 — API MERGES GITHUB DATA WITH DATABASE STATE
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

📄 File: src/app/api/repositories/route.ts  (lines 46-54)

    // Get all repos this user has in OUR database
    const dbRepos = await prisma.repository.findMany({ where: { userId: user.id } });

    // Create a lookup map: githubId → our database record
    const dbRepoMap = new Map(dbRepos.map(r => [r.githubId, r]));

    // Merge: for each GitHub repo, attach our isAiEnabled status
    function processRepos(allRepositories, dbRepoMap) {
      return allRepositories.map(repo => ({
        githubId: repo.id,           // from GitHub
        name: repo.name,             // from GitHub
        isAiEnabled: dbRepoMap.get(repo.id)?.isAiEnabled || false,  // from OUR database
        dbId: dbRepoMap.get(repo.id)?.id || null,                   // from OUR database
        installationId: repo.installationId,   // from GitHub
        // ... etc
      }));
    }


STEP 6 — DATA FLOWS BACK TO UI
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

📄 File: src/app/dashboard/page.tsx  (lines 19-21)

    const data = await res.json();     // { repositories: [...] }
    setRepositories(data.repositories);

📄 File: src/app/dashboard/page.tsx  (lines 66-72)

    // Each repo object is passed to a RepoCard component
    {repositories.map((repo) => (
      <RepoCard
        key={repo.githubId}
        repo={repo}              // ← the merged GitHub + DB data
        onToggle={async (enabled) => await handleToggle(repo, enabled)}
      />
    ))}
```

**The complete wire:**
```
dashboard/page.tsx  →  fetch("/api/repositories")
                           ↓
api/repositories/route.ts  →  auth.api.getSession() → auth.ts → prisma.ts → DB (verify user)
                           →  prisma.account.findFirst() → prisma.ts → DB (get GitHub token)
                           →  new Octokit(token) → GitHub API (list installations & repos)
                           →  prisma.repository.findMany() → prisma.ts → DB (get AI toggle states)
                           →  merge and return JSON
                           ↓
dashboard/page.tsx  →  setRepositories() → renders RepoCard components
```

---

## ⚡ WIRE 4: Toggle AI Review — Switch Flip to Database Save

```
STEP 1 — USER FLIPS THE SWITCH
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

📄 File: src/components/RepoCard.tsx  (lines 27-37)

    const handleToggle = async () => {
      setLoading(true);                  // show spinner on the switch
      await onToggle(!enabled);          // ← this calls the parent's handleToggle
      setEnabled(!enabled);              // flip the local state
      toast.success("AI Reviews Enabled for my-repo");  // show notification
    };

📄 File: src/app/dashboard/page.tsx  (lines 30-39)

    // This is the onToggle passed to RepoCard
    const handleToggle = async (repo, isEnabled) => {
      const res = await fetch("/api/repositories/toggle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repo, isEnabled }),
        //                     ↑               ↑
        //     full repo object from WIRE 3     boolean (true = enable, false = disable)
      });
    };


STEP 2 — API SAVES TO DATABASE
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

📄 File: src/app/api/repositories/toggle/route.ts  (lines 21-41)

    // "Upsert" = "update if exists, create if it doesn't"
    const upsertedRepo = await prisma.repository.upsert({
      where: { githubId: repo.githubId },    // find by GitHub ID

      update: {
        isAiEnabled: isEnabled,               // just flip the toggle
        installationId: repo.installationId,  // keep installation ID fresh
      },

      create: {                               // if repo not in our DB yet:
        githubId: repo.githubId,
        name: repo.name,
        fullName: repo.fullName,
        owner: repo.owner,
        userId: user.id,                      // link to current user
        isAiEnabled: isEnabled,
        installationId: repo.installationId,
      },
    });
```

**Why upsert matters:** The first time you toggle a repo, it doesn't exist in our `repository` table (we only stored GitHub data in memory during WIRE 3). The upsert creates it. After that, toggling just updates `isAiEnabled`.

**The complete wire:**
```
RepoCard (Switch click) → onToggle callback → dashboard/page.tsx handleToggle
→ fetch POST /api/repositories/toggle
→ toggle/route.ts → auth.api.getSession() → auth.ts → prisma.ts → DB (verify user)
→ prisma.repository.upsert() → prisma.ts → DB (save isAiEnabled)
→ response back → RepoCard updates local state + shows toast
```

---

## ⚡ WIRE 5: Webhook Arrival — GitHub Notifies Our App

This wire runs WITHOUT any user being on the website. It starts from GitHub's servers.

```
STEP 1 — SOMETHING TRIGGERS ON GITHUB
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

    A developer opens a Pull Request on a GitHub repo that has our GitHub App installed.

    GitHub automatically sends an HTTP POST request to our webhook URL:
    → POST https://your-app.com/api/webhooks/github

    The request includes:
    - Header: x-hub-signature-256 = "sha256=abc123..."  (proof it came from GitHub)
    - Header: x-github-event = "pull_request"
    - Body: { action: "opened", pull_request: {...}, repository: {...}, installation: {id: 456} }


STEP 2 — OUR APP VERIFIES & DISPATCHES
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

📄 File: src/app/api/webhooks/github/route.ts

    // Line 5-7: Create a verifier using our secret
    const webhooks = new Webhooks({
      secret: process.env.GITHUB_WEBHOOK_SECRET,
      //      ↑ must match the secret we configured in GitHub App settings
    });

    // Line 17: Verify the signature — is this really from GitHub?
    const isVerified = await webhooks.verify(bodyText, signature);
    // If someone random sends a POST to this URL, this will return false → 401

    // Line 25: Only react to PR opened/updated/reopened events
    if (event === "pull_request" && (payload.action === "opened" || ...)) {

        // Line 35-45: Send an event to Inngest (the background job system)
        await inngest.send({
          name: "github.pull_request",   // ← this event name connects to process_pull_request.ts
          data: {
            installationId,              // which GitHub App installation
            repoId: repo.id,             // GitHub's numeric repo ID
            repoName: repo.name,         // e.g. "my-cool-app"
            owner: repo.owner.login,     // e.g. "SuryanshJasrotia"
            pullNumber: pr.number,       // e.g. 42
            headSha: pr.head.sha,        // the latest commit hash
          }
        });
    }
```

**THE KEY CONNECTION:** The `inngest.send({ name: "github.pull_request" })` call is what **links** this webhook route to the PR processing function. Let me show you how:

```
📄 src/app/api/webhooks/github/route.ts (line 35):
    await inngest.send({ name: "github.pull_request", ... });
                         ↑
                         This event name must EXACTLY match:
                         ↓
📄 src/inngest/functions/process_pull_request.ts (line 9):
    { event: "github.pull_request" }


But HOW does Inngest know where to find this function? Via:

📄 src/app/api/inngest/route.ts (lines 6-9):
    export const { GET, POST, PUT } = serve({
      client: inngest,
      functions: [indexRepository, processPullRequest],
      //          ↑ registered here! Inngest knows these functions exist
    });
    // This creates an endpoint at /api/inngest that Inngest polls to discover and run functions
```

**The complete wire:**
```
GitHub PR event → POST /api/webhooks/github
→ webhooks/github/route.ts → @octokit/webhooks verify signature
→ inngest.send({ name: "github.pull_request", data: {...} })
→ Inngest receives event → matches to processPullRequest function
→ Runs process_pull_request.ts (see WIRE 7)
```

---

## ⚡ WIRE 6: Repository Indexing — Code to Vectors

This is the background job that makes RAG possible by "memorizing" your codebase.

```
TRIGGER: inngest.send({ name: "repo.index", data: { repoId: "..." } })

📄 File: src/inngest/functions/index_repository.ts

    STEP 1 — fetch-repo-details:
    │
    │   prisma.repository.findUnique({ where: { id: repoId } })
    │   ↑ from prisma.ts → PostgreSQL
    │   Returns: { owner, name, installationId, githubId }
    │
    STEP 2 — fetch-repo-tree:
    │
    │   const octokit = await getInstallationOctokit(installationId);
    │   ↑ from github.ts → creates a GitHub client for this specific installation
    │
    │   octokit.rest.repos.get() → gets default branch name
    │   octokit.rest.git.getTree({ recursive: "1" }) → gets ALL files in the repo
    │
    │   Filter: only keep files that are:
    │   - type "blob" (actual files, not directories)
    │   - smaller than 100KB
    │   - code files (.ts, .js, .py, .go, .java, .html, .css, .json, .md, etc.)
    │
    STEP 3 to N — process-batch-{i}:  (runs in loops of 10 files at a time)
    │
    │   For each file in the batch:
    │   │
    │   │   octokit.rest.git.getBlob() → fetch the file's content from GitHub
    │   │   ↑ from github.ts
    │   │
    │   │   Buffer.from(content, "base64").toString("utf8") → decode the content
    │   │
    │   │   chunkText(content, 1500) → split into ~1500 character pieces
    │   │   ↑ helper function at the bottom of the same file
    │   │
    │   │   generateEmbeddings(chunks) → turn each chunk into a vector
    │   │   ↑ from gemini.ts → calls Gemini's text-embedding-004 model
    │   │
    │   │   For each chunk + its embedding:
    │   │       vectorsToUpsert.push({
    │   │         id: "{githubId}-{filePath}-{chunkIndex}",
    │   │         values: [0.123, -0.456, 0.789, ...],  ← the embedding (768 numbers)
    │   │         metadata: {
    │   │           repoId: repo.githubId,    ← so we can filter by repo later
    │   │           filePath: "src/utils.ts", ← so we know what file this came from
    │   │           content: "function foo..." ← the actual text (stored for retrieval)
    │   │         }
    │   │       })
    │   │
    │   pinecone.index(indexName).upsert(vectorsToUpsert)
    │   ↑ from pinecone.ts → sends all vectors to Pinecone in one batch
    │
    DONE: return { success: true, processedFiles: files.length }
```

**The complete wire:**
```
inngest event "repo.index" → index_repository.ts
→ prisma.ts → DB (fetch repo details)
→ github.ts → GitHub API (get file tree)
→ github.ts → GitHub API (get file contents, in batches of 10)
→ gemini.ts → Gemini API (generate embeddings)
→ pinecone.ts → Pinecone (store vectors)
```

---

## ⚡ WIRE 7: PR Review Pipeline — The Main Brain

This is the most complex wire. It's what makes the whole app valuable.

```
TRIGGER: Event "github.pull_request" arrives (sent by WIRE 5)

📄 File: src/inngest/functions/process_pull_request.ts

    Receives event.data:
    { installationId, repoId, repoName, owner, pullNumber, headSha }


    STEP 1 — fetch-repo:
    │
    │   prisma.repository.findUnique({ where: { githubId: repoId } })
    │   ↑ from prisma.ts → looks up the repo in OUR database
    │
    │   CHECK: if (!repo || !repo.isAiEnabled) → SKIP (return early)
    │   ↑ THIS is where the toggle from WIRE 4 matters! If the user
    │     didn't enable AI review, we stop right here.
    │
    │
    STEP 2 — record-pr:
    │
    │   prisma.pullRequest.upsert({
    │     where: { repositoryId + githubPrNumber },  ← composite unique key
    │     update: { headSha, status: "PROCESSING" },
    │     create: { repositoryId, githubPrNumber, headSha, status: "PROCESSING" },
    │   })
    │   ↑ from prisma.ts → creates or updates the PR record
    │   The status goes from "PENDING" → "PROCESSING"
    │
    │
    STEP 3 — fetch-diff:
    │
    │   const octokit = await getInstallationOctokit(installationId);
    │   ↑ from github.ts → authenticates as our GitHub App for this installation
    │
    │   octokit.rest.pulls.get({
    │     owner, repo: repoName, pull_number: pullNumber,
    │     mediaType: { format: "diff" }  ← special: returns raw diff text, not JSON!
    │   })
    │
    │   Result: a string like:
    │   "diff --git a/src/utils.ts b/src/utils.ts
    │    --- a/src/utils.ts
    │    +++ b/src/utils.ts
    │    @@ -1,3 +1,5 @@
    │    +function newHelper() {
    │    +  return true;
    │    +}"
    │
    │
    STEP 4 — rag-retrieval:  ← THIS IS THE RAG MAGIC 🧠
    │
    │   // Turn the diff into a vector
    │   const diffEmbedding = await generateEmbeddings([diffText.slice(0, 5000)]);
    │   ↑ from gemini.ts → Gemini's embedding model
    │   ↑ only first 5000 chars of diff (embedding models have size limits)
    │
    │   // Search Pinecone for the 5 most similar code chunks
    │   const index = pinecone.index(indexName);
    │   ↑ from pinecone.ts
    │
    │   const queryResponse = await index.query({
    │     vector: diffEmbedding[0],       ← "find things similar to this diff"
    │     topK: 5,                        ← "give me the 5 best matches"
    │     includeMetadata: true,          ← "include the actual code text"
    │     filter: { repoId: { $eq: repo.githubId } }  ← "only from THIS repo"
    │   });
    │
    │   // Format the results
    │   return queryResponse.matches.map(m =>
    │     `File: ${m.metadata.filePath}\n${m.metadata.content}`
    │   );
    │   // Result: an array of strings, each containing a related code chunk
    │
    │
    STEP 5 — gemini-review:
    │
    │   // Build the prompt — combining the diff AND the related code
    │   const prompt = `
    │     You are a senior Software Engineer reviewing a Pull Request.
    │
    │     === REPOSITORY CONTEXT ===          ← the 5 chunks from Pinecone (STEP 4)
    │     ${retrievedContext.join("...")}
    │     ==========================
    │
    │     === PR DIFF ===                     ← the actual diff (STEP 3)
    │     ${diffText}
    │     ==========================
    │
    │     Return a structured JSON:
    │     { "summary": "...", "issues": [...], "architecturalImpact": "...", "suggestions": [...] }
    │   `;
    │
    │   const aiReviewJson = generateReview(prompt);
    │   ↑ from gemini.ts → sends to Gemini 2.5 Pro with temperature 0.2
    │
    │   Result: a JSON string like:
    │   {
    │     "summary": "This PR adds a new helper function...",
    │     "issues": [{ "file": "src/utils.ts", "line": 5, "description": "...", "severity": "MEDIUM" }],
    │     "architecturalImpact": "This change is consistent with the existing utility pattern...",
    │     "suggestions": [{ "file": "src/utils.ts", "description": "Consider adding error handling" }]
    │   }
    │
    │
    STEP 6 — save-review:
    │
    │   prisma.review.create({
    │     data: {
    │       pullRequestId: dbPr.id,           ← links to the PR from STEP 2
    │       summary: parsedReview.summary,
    │       issues: parsedReview.issues,       ← stored as JSON in PostgreSQL
    │       architecturalImpact: parsedReview.architecturalImpact,
    │       suggestions: parsedReview.suggestions, ← stored as JSON
    │     }
    │   })
    │
    │   prisma.pullRequest.update({ status: "COMPLETED" })
    │   ↑ status goes from "PROCESSING" → "COMPLETED"
    │
    │
    STEP 7 — post-github-comment:
    │
    │   const octokit = await getInstallationOctokit(installationId);
    │   ↑ from github.ts
    │
    │   // Format the review as a markdown comment
    │   let commentBody = `
    │     ## AI PR Review ✨
    │     **Summary:** ${parsedReview.summary}
    │     **Architecture Impact:** ${parsedReview.architecturalImpact}
    │     **Found Issues:** ...
    │   `;
    │
    │   octokit.rest.issues.createComment({
    │     owner, repo: repoName, issue_number: pullNumber,
    │     body: commentBody
    │   });
    │   // ↑ This posts a visible comment on the GitHub PR!
    │   //   (GitHub's API treats PRs as issues, so we use issues.createComment)
    │
    │
    ERROR HANDLING:
    │
    │   If ANYTHING in steps 3-7 fails:
    │   prisma.pullRequest.update({ status: "FAILED" })
    │   // status goes to "FAILED" so the UI can show what happened
```

**The complete wire:**
```
Inngest event "github.pull_request"
→ prisma.ts → DB (check repo exists + AI enabled)
→ prisma.ts → DB (create/update PR record, status=PROCESSING)
→ github.ts → GitHub API (fetch raw diff)
→ gemini.ts → Gemini (embed the diff into a vector)
→ pinecone.ts → Pinecone (search for 5 similar code chunks)
→ gemini.ts → Gemini 2.5 Pro (generate structured review)
→ prisma.ts → DB (save review + mark PR as COMPLETED)
→ github.ts → GitHub API (post review as PR comment)
```

---

## ⚡ WIRE 8: Viewing a Review — Database to Screen

This is the simplest wire because it's a **Server Component** — it runs on the server and queries the DB directly.

```
📄 File: src/app/dashboard/reviews/[id]/page.tsx

    // This function runs on the SERVER (no "use client" at the top!)
    export default async function ReviewPage(props) {

      // Line 12-21: Directly query the database
      const review = await prisma.review.findUnique({
        where: { id: params.id },
        include: {
          pullRequest: {           // also join the PullRequest table
            include: {
              repository: true,    // and the Repository table
            }
          }
        }
      });
      // ↑ from prisma.ts → PostgreSQL
      //
      // Result: {
      //   summary: "This PR adds...",
      //   issues: [{file: "...", severity: "HIGH", ...}],
      //   architecturalImpact: "...",
      //   suggestions: [{file: "...", description: "..."}],
      //   pullRequest: {
      //     githubPrNumber: 42,
      //     repository: { fullName: "SuryanshJasrotia/my-repo" }
      //   }
      // }

      // The rest of the file just renders this data to HTML
      // issues and suggestions are JSON columns → cast to arrays and .map() over them
    }
```

**The complete wire:**
```
Browser navigates to /dashboard/reviews/abc-123
→ Next.js Server Component renders
→ prisma.ts → DB (fetch review + PR + repo in one query using include)
→ Server renders HTML with the review data
→ HTML sent to browser
```

---

## 🔑 The Two GitHub Authentication Systems

This is a common point of confusion. The app uses **two completely separate** ways to talk to GitHub:

### System 1: OAuth (User Login)
```
Purpose:     Let users log in with their GitHub account
Created in:  src/lib/auth.ts (Better Auth's socialProviders.github)
Env vars:    GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET
Token:       Stored in Account table as accessToken
Used in:     src/app/api/repositories/route.ts (to list user's installations)
Permissions: Whatever the OAuth App is configured to access
```

### System 2: GitHub App (Machine Access)
```
Purpose:     Let our APP read code, diffs, and post comments on repos
Created in:  src/lib/github.ts (new App() from octokit)
Env vars:    GITHUB_APP_ID, GITHUB_APP_PRIVATE_KEY
Token:       Generated on-the-fly per installation via getInstallationOctokit()
Used in:     src/inngest/functions/*.ts (background jobs)
Permissions: Whatever the GitHub App is configured to access (repo contents, PRs, etc.)
```

### Why two?
- **OAuth** identifies the **human** — "who is logged in?"
- **GitHub App** identifies **our application** — "what can our bot do on these repos?"

When a user visits the dashboard, we use **their OAuth token** to see which repos they have access to. But when we need to read code files or post a comment as our bot, we use the **GitHub App's installation token**.

---

## 🔄 The Singleton Pattern — Why `globalThis`?

You'll see this pattern in `prisma.ts` and `pinecone.ts`:

```typescript
const globalForPrisma = globalThis as unknown as { prisma: PrismaClient };
export const prisma = globalForPrisma.prisma || new PrismaClient({ adapter });
if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
```

**Why?** In development, Next.js hot-reloads your code frequently. Each reload would create a NEW database connection, and you'd quickly run out of database connections. By storing the client on `globalThis`, we reuse the same connection across reloads.

In **production**, this isn't needed (the app loads once), which is why the check is `!== "production"`.

---

## 🌊 Complete Data Flow Diagram

Here's every data flow in the entire app on one diagram:

```
┌─────────────── HUMAN WORLD ────────────────────────────────────────────────┐
│                                                                            │
│  👤 User opens app                                                         │
│      │                                                                     │
│      ▼                                                                     │
│  ┌─────────────────┐   authClient.signIn()    ┌─────────────────────────┐  │
│  │   page.tsx       │────────────────────────▶│  /api/auth/[...all]     │  │
│  │   (Login Page)   │                         │  ← auth.ts ← prisma.ts │  │
│  └─────────────────┘                         └────────────┬────────────┘  │
│                                                           │               │
│                              ┌─────────────── GitHub ─────┤               │
│                              │   OAuth                     │               │
│                              │   Consent                   │               │
│                              │   Page                      │               │
│                              └──────────────┬──────────────┘               │
│                                             │ callback with code           │
│                                             ▼                              │
│                              ┌──────────────────────────┐                  │
│                              │  Better Auth exchanges    │                  │
│                              │  code for token, stores   │                  │
│                              │  User + Account + Session │                  │
│                              │  in PostgreSQL via Prisma │                  │
│                              └──────────────┬───────────┘                  │
│                                             │ redirect to /dashboard       │
│                                             ▼                              │
│  ┌──────────────────────────────────────────────────────────────────────┐  │
│  │   dashboard/layout.tsx                                               │  │
│  │   ├─ authClient.useSession() → verifies cookie → shows navbar       │  │
│  │   │                                                                  │  │
│  │   └─ dashboard/page.tsx                                              │  │
│  │      ├─ fetch("/api/repositories")                                   │  │
│  │      │    ↓                                                          │  │
│  │      │  /api/repositories/route.ts                                   │  │
│  │      │    ├─ auth.api.getSession() → verify user                     │  │
│  │      │    ├─ prisma.account.findFirst() → get GitHub OAuth token     │  │
│  │      │    ├─ Octokit(token) → GitHub API → list installations + repos│  │
│  │      │    ├─ prisma.repository.findMany() → get AI toggle states     │  │
│  │      │    └─ return merged JSON                                      │  │
│  │      │                                                               │  │
│  │      └─ Renders <RepoCard> for each repo                            │  │
│  │           │                                                          │  │
│  │           │  User flips switch                                       │  │
│  │           ▼                                                          │  │
│  │         fetch POST /api/repositories/toggle                          │  │
│  │           ↓                                                          │  │
│  │         /api/repositories/toggle/route.ts                            │  │
│  │           ├─ auth.api.getSession() → verify user                     │  │
│  │           └─ prisma.repository.upsert() → save isAiEnabled to DB    │  │
│  └──────────────────────────────────────────────────────────────────────┘  │
│                                                                            │
└──────────────── HUMAN WORLD ENDS HERE ─────────────────────────────────────┘


┌─────────────── MACHINE WORLD (runs automatically) ─────────────────────────┐
│                                                                             │
│  🔔 Someone opens a PR on GitHub                                            │
│      │                                                                      │
│      ▼                                                                      │
│  ┌───────────────────────────────────────────────┐                          │
│  │  GitHub sends POST to /api/webhooks/github     │                          │
│  │                                                │                          │
│  │  webhooks/github/route.ts:                     │                          │
│  │   ├─ @octokit/webhooks.verify() → check sig    │                          │
│  │   ├─ filter for "pull_request" opened/sync     │                          │
│  │   └─ inngest.send("github.pull_request", data) │                          │
│  └──────────────────────┬────────────────────────┘                          │
│                         │                                                    │
│                         │ event                                              │
│                         ▼                                                    │
│  ┌──────────────────────────────────────────────────────────────┐            │
│  │  Inngest picks up event, matches to process_pull_request.ts  │            │
│  │  (registered in /api/inngest/route.ts via serve())           │            │
│  │                                                              │            │
│  │  Step 1: prisma → DB     → check repo exists + isAiEnabled  │            │
│  │  Step 2: prisma → DB     → create PR record (PROCESSING)    │            │
│  │  Step 3: github.ts → GitHub API → fetch PR diff             │            │
│  │  Step 4: gemini.ts → Gemini → embed diff into vector        │            │
│  │          pinecone.ts → Pinecone → find 5 related code chunks│            │
│  │  Step 5: gemini.ts → Gemini 2.5 Pro → generate review JSON  │            │
│  │  Step 6: prisma → DB     → save review (COMPLETED)          │            │
│  │  Step 7: github.ts → GitHub API → post comment on PR        │            │
│  └──────────────────────────────────────────────────────────────┘            │
│                                                                             │
│  📝 Review is now visible:                                                  │
│     - On GitHub as a PR comment                                             │
│     - On our app at /dashboard/reviews/[id]                                 │
│       └─ Server Component → prisma → DB → render HTML                       │
│                                                                             │
└─────────────── MACHINE WORLD ──────────────────────────────────────────────┘
```

---

## 🧩 Summary: Every File and Its Role

| File | Role | Connects To |
|---|---|---|
| `src/lib/prisma.ts` | Database connection | PostgreSQL via `DATABASE_URL` |
| `src/lib/auth.ts` | Server auth config | `prisma.ts` + GitHub OAuth env vars |
| `src/lib/auth-client.ts` | Browser auth hooks | `auth.ts` via HTTP (`/api/auth/*`) |
| `src/lib/github.ts` | GitHub App client | GitHub API via `GITHUB_APP_ID` + private key |
| `src/lib/gemini.ts` | AI embeddings + reviews | Google Gemini via `GEMINI_API_KEY` |
| `src/lib/pinecone.ts` | Vector database | Pinecone via `PINECONE_API_KEY` |
| `src/inngest/client.ts` | Background job client | Inngest service |
| `src/app/api/auth/[...all]/route.ts` | Auth endpoints | `auth.ts` |
| `src/app/api/repositories/route.ts` | List user repos | `auth.ts` + `prisma.ts` + GitHub user API |
| `src/app/api/repositories/toggle/route.ts` | Toggle AI review | `auth.ts` + `prisma.ts` |
| `src/app/api/webhooks/github/route.ts` | Receive PR events | `inngest/client.ts` + `@octokit/webhooks` |
| `src/app/api/inngest/route.ts` | Serve background jobs | `inngest/client.ts` + both inngest functions |
| `src/inngest/functions/index_repository.ts` | Index repo code | `prisma.ts` + `github.ts` + `gemini.ts` + `pinecone.ts` |
| `src/inngest/functions/process_pull_request.ts` | AI review a PR | `prisma.ts` + `github.ts` + `gemini.ts` + `pinecone.ts` |
| `src/app/page.tsx` | Login page | `auth-client.ts` |
| `src/app/layout.tsx` | Root HTML shell | Tailwind CSS + Inter font |
| `src/app/dashboard/layout.tsx` | Dashboard navbar + auth guard | `auth-client.ts` |
| `src/app/dashboard/page.tsx` | Repo list page | `/api/repositories` + `/api/repositories/toggle` |
| `src/app/dashboard/reviews/[id]/page.tsx` | Review detail page | `prisma.ts` directly (Server Component) |
| `src/components/RepoCard.tsx` | Repo card with AI toggle | Parent's `onToggle` callback |
| `prisma/schema.prisma` | Database table definitions | Used by `prisma.ts` to generate the client |

---

> 💡 **The golden rule:** Every external service (GitHub, Gemini, Pinecone, PostgreSQL) is accessed through exactly ONE file in `src/lib/`. Every other file in the app imports from `src/lib/` to reach the outside world. That's the architecture.
