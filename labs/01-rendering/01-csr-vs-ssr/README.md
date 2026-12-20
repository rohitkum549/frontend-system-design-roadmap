# Lab 1.1 — CSR vs SSR (Fintech Account Summary)

A zero-dependency, runnable Node 22 lab + Next.js App Router TypeScript TODO scaffold comparing **Client-Side Rendering (CSR)** and **Server-Side Rendering (SSR)** for a modeled banking account summary page.

## Run Locally

```bash
cd labs/01-rendering/01-csr-vs-ssr
npm start
```

Open:
- `http://localhost:3101/` — Comparison index
- `http://localhost:3101/csr` — CSR route (fast TTFB, browser fetch waterfall)
- `http://localhost:3101/ssr` — SSR route (server-fetched HTML + hydration)

## Quick Automated Check (Headers & HTML Comparison)

In another terminal (or run the built-in self-test):

```bash
npm run verify
```

This prints **TTFB**, **HTML payload content**, and **`Cache-Control` headers** for both `/csr` and `/ssr`.

## Your TODOs

### Part A — Live Server (`server.mjs`)
1. **TODO 1 (Security / CDN Leak Prevention):** Fix the `Cache-Control` header on `/ssr` (currently intentionally unsafe `public, max-age=60`!) to `private, no-store, max-age=0`.
2. **TODO 2 (Eliminate Server Waterfall):** Replace sequential `await fetchAccount()` followed by `await fetchTransactions()` in `/ssr` with `Promise.all(...)` and measure how much TTFB drops!
3. **TODO 3 (Prevent Hydration Mismatch):** Ensure server and client format the statement timestamp using the same explicit `timeZone` (`Asia/Kolkata`) instead of relying on host-local timezone.

### Part B — Production Next.js TypeScript (`nextjs-app-router-todo.tsx`)
4. Review and fill in the 4 production TODOs covering `dynamic`, `cache: "no-store"`, parallel fetching, and explicit locale/timezone formatting.

## Mini System Design Prompt

Your banking app's `/transactions` page currently uses CSR and shows a **2.8s LCP on 4G mobile devices** right after login:
1. Would you move it to SSR, keep CSR, or use a hybrid? Why?
2. What exact `Cache-Control` header would you set?
3. What single backend issue could make SSR *worse* than CSR here?
4. Which 3 RUM metrics would you track to validate the change?
