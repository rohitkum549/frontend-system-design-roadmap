# Lab 1.2 — Static Site Generation (SSG)

A zero-dependency Node 22 static site generator + CDN-header simulator modeling public banking product pages (Fixed Deposit, Savings Account, Rewards Credit Card) with an interactive client-side FD/interest estimator.

## Run Locally

```bash
cd labs/01-rendering/02-static-site-generation
npm run build   # Pre-renders HTML + content-hashed JS into dist/
npm start       # Serves dist/ at http://localhost:3102
```

## Automated Check (Build Time, TTFB, Cache Headers & Leak Check)

```bash
npm run verify
```

This builds `dist/`, starts an ephemeral server, fetches a pre-built product page + hashed JS chunk, and prints **build time**, **serve TTFB**, **`Cache-Control` headers**, and whether internal fields leaked into public HTML.

## Your TODOs

### Part A — Static Builder (`build.mjs`)
1. **TODO 1 (Public DTO Projection):** Currently `build.mjs` serializes the full CMS object—including `internalRiskNote` and `upcomingUnannouncedRate`—into the public HTML `<script id="__INITIAL_DATA__">` payload! Map each product to a safe public DTO before embedding it.
2. **TODO 2 (Parallel Build Concurrency):** Try replacing the sequential loop with batched `Promise.all` (e.g., max concurrency of 2) and watch `buildTimeMs` drop without slamming the CMS.

### Part B — Edge Server Headers (`server.mjs`)
3. **TODO 3 (Fix HTML `Cache-Control`):** Currently `.html` responses are intentionally served with `public, max-age=31536000, immutable` (dangerous!). Change `.html` to `public, max-age=0, must-revalidate` while keeping `immutable` strictly on content-hashed assets under `/assets/`.

### Part C — Production Next.js TypeScript (`nextjs-app-router-todo.tsx`)
4. Complete the 4 TODOs covering `dynamic = "force-static"`, `dynamicParams = false`, `generateStaticParams()`, and safe DTO mapping.

## Mini System Design Prompt

Your digital banking platform is launching **200 public product pages**, a **live daily FX rates banner**, and a **logged-in Pre-Approved Offer card**:
1. Which rendering strategy (SSG / CSR / SSR) would you pick for each piece?
2. Which `Cache-Control` header belongs on the HTML vs hashed JS bundles?
3. What happens when compliance updates a fee schedule in the CMS?
