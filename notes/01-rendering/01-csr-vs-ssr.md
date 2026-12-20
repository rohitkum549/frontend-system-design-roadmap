# 1.1 CSR vs SSR (Client-Side Rendering vs Server-Side Rendering)

> **Section:** 1. Rendering | **Level:** SDE-2 / Senior SWE | **Primary Stack:** React + Next.js (TS), Angular comparison

---

## 1. What

**Client-Side Rendering (CSR)** and **Server-Side Rendering (SSR)** define *where* HTML is generated from your application state and component tree before the user sees content.

- **CSR (Client-Side Rendering):** The server sends a minimal HTML shell (often `<div id="root"></div>`) and JavaScript bundles. The browser downloads, parses, and executes JavaScript, fetches data from APIs, and constructs the DOM on the client.
- **SSR (Server-Side Rendering):** On each incoming HTTP request, the server executes the framework code, fetches required data, renders components into a complete HTML string, and sends populated HTML to the browser. The browser paints the HTML quickly, then downloads JavaScript to **hydrate** it (attach event listeners and make it interactive).

---

## 2. Why

Choosing between CSR and SSR directly impacts:

- **Perceived load performance:** Users on slow networks or low-end mobile devices see real content much earlier with SSR (better FCP/LCP) instead of a blank screen or spinner.
- **SEO & social previews:** Search engine crawlers (and social unfurlers like Slack/WhatsApp/LinkedIn) reliably consume HTML returned immediately by SSR without executing heavy client JavaScript.
- **Infrastructure cost & scalability:** CSR shifts rendering CPU cost to the user's device and serves cheap static assets via CDN. SSR moves rendering CPU cost and data-fetch latency to your servers.
- **Security & data boundaries:** Authenticated banking flows have different caching and privacy constraints than public marketing pages.

---

## 3. How (Internal Mechanics)

### CSR Lifecycle

1. Browser requests `GET /dashboard`.
2. CDN/server immediately responds with a tiny `index.html` containing `<script>` tags (very fast TTFB).
3. Browser downloads, parses, and executes the JS bundle (blocking render while JS runs).
4. App mounts into `#root`, triggers `fetch('/api/accounts')` (network waterfall begins *after* JS finishes).
5. API responds with JSON → React/Angular renders DOM → **First Contentful Paint (FCP)** & **Largest Contentful Paint (LCP)** happen only here.
6. App is interactive shortly after final render.

### SSR Lifecycle

1. Browser requests `GET /accounts`.
2. Server receives request, verifies session cookie, executes component tree, and awaits backend API calls (`getAccounts()`).
3. Server serializes the HTML markup (and often initial state payload) into the HTTP response. **TTFB** waits until server data fetching and rendering finish.
4. Browser receives full HTML and immediately parses/paints it (**FCP/LCP** can happen early, even before JS completes).
5. Browser downloads JS bundle in parallel/after HTML.
6. Framework runs **hydration**: walks the server-rendered DOM, reconciles component tree state, and attaches event handlers. Only now does the page respond to clicks (**INP / interactivity**).

### Core Metrics Comparison

| Metric | CSR | SSR |
| --- | --- | --- |
| **TTFB** (Time to First Byte) | Very fast (static HTML from CDN) | Slower (waits for server render + API calls) |
| **FCP / LCP** | Slow on cold load (HTML → JS → API → Paint) | Fast (meaningful HTML arrives first) |
| **Time to Interactive** | Soon after JS + data finish | Gap between visible HTML and hydration completion |
| **Server CPU / Cost** | Very low (static CDN hosting) | Higher (per-request compute) |
| **Network Waterfalls** | Browser-side chain (often slow RTT) | Server-to-API on low-latency internal network |

---

## 4. Real-World Examples

### General Production Examples
- **SSR:** E-commerce product pages (Amazon/Flipkart), news feeds, public SaaS pricing/docs where SEO and cold-load LCP drive conversion.
- **CSR:** Internal admin consoles, collaborative canvas apps (Figma, Miro), dense analytics tools behind login where users keep tabs open for hours and SEO does not apply.

### Fintech / Banking Scenario (Modeled for Apps Like Lynqx)
In a digital banking platform, you rarely pick strictly CSR *or* strictly SSR for the entire product—you match the strategy to each route:

- **Public pages (Interest rates, loan eligibility info, help center, marketing):** Prefer **SSR** (or SSG/ISR) for fast mobile LCP and strong SEO + accurate link previews.
- **Authenticated Account Summary / Statement Landing:** **SSR** (or hybrid Streaming SSR) can return the authenticated shell and initial balance/transactions fast using internal backend latency—**strictly with `Cache-Control: private, no-store`** so user financial data is never cached in a shared CDN.
- **Interactive Funds Transfer / Multi-step KYC Upload / Live Spend Charts:** Prefer **CSR** (client components inside an app shell) because they are highly stateful, rely on browser APIs (camera/file inputs, Web Crypto, clipboard), require zero SEO, and stay behind authentication.

---

## 5. Implementation

### A. React CSR (Client-Side Fetch)

```tsx
// AccountSummaryCSR.tsx
import { useEffect, useState } from "react";

interface AccountSummary {
  accountId: string;
  availableBalance: number;
  currency: string;
}

export function AccountSummaryCSR() {
  const [account, setAccount] = useState<AccountSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    fetch("/api/accounts/primary", { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<AccountSummary>;
      })
      .then(setAccount)
      .catch((err) => {
        if (err.name !== "AbortError") setError(err.message);
      });

    return () => controller.abort();
  }, []);

  if (error) return <p role="alert">Failed to load account: {error}</p>;
  if (!account) return <p aria-busy="true">Loading account balance...</p>;

  return (
    <section>
      <h2>Primary Account ({account.accountId})</h2>
      <p>
        {account.currency} {account.availableBalance.toLocaleString()}
      </p>
    </section>
  );
}
```

### B. Next.js App Router SSR (Dynamic Per-Request Server Rendering)

```tsx
// app/accounts/page.tsx
import { cookies } from "next/headers";

interface AccountSummary {
  accountId: string;
  availableBalance: number;
  currency: string;
}

// Opt out of static prerendering for per-user banking data
export const dynamic = "force-dynamic";

async function getPrimaryAccount(sessionToken: string): Promise<AccountSummary> {
  const res = await fetch(`${process.env.CORE_BANKING_API_URL}/accounts/primary`, {
    headers: { Authorization: `Bearer ${sessionToken}` },
    cache: "no-store", // Never store sensitive user data in shared server cache
  });

  if (!res.ok) {
    throw new Error(`Failed to fetch account: ${res.status}`);
  }
  return res.json();
}

export default async function AccountsPage() {
  const cookieStore = await cookies();
  const sessionToken = cookieStore.get("session")?.value ?? "";
  const account = await getPrimaryAccount(sessionToken);

  return (
    <section>
      <h2>Primary Account ({account.accountId})</h2>
      <p>
        {account.currency} {account.availableBalance.toLocaleString()}
      </p>
    </section>
  );
}
```

> **Note:** In Next.js App Router, reading `cookies()`/`headers()` or setting `cache: "no-store"` already opts the route into dynamic rendering. Adding `export const dynamic = "force-dynamic"` makes intent explicit for teammates reviewing banking code.

### C. Angular Comparison (CSR vs SSR)

- **Angular CSR (Default SPA):** `bootstrapApplication(AppComponent)` renders into `<app-root></app-root>` in the browser. Data is fetched inside `ngOnInit` / `rxResource` / `HttpClient`.
- **Angular SSR (`@angular/ssr`):** Uses `provideServerRendering()` + `provideClientHydration()`. Angular renders HTML on the Express/Node server (or prerenders) and transfers `HttpClient` responses via `TransferState` so the browser does not duplicate the same API call during hydration.
- **Key Difference vs Next.js:** React Server Components (covered in 1.8) avoid sending component JS to the client for server-only UI; classic Angular SSR + Hydration still ships the component JS to hydrate on the client (though Angular incremental hydration is narrowing this gap).

---

## 6. Architecture Diagram

```mermaid
sequenceDiagram
    autonumber
    participant B as Browser
    participant C as CDN / Server
    participant A as Banking API

    rect rgb(235, 244, 255)
        Note over B,A: CSR Flow (Fast TTFB, Late FCP/LCP)
        B->>C: GET /accounts
        C-->>B: Minimal HTML shell + JS refs
        B->>C: Download JS bundle
        B->>B: Parse & execute JS, mount app
        B->>A: GET /api/accounts/primary
        A-->>B: JSON payload
        B->>B: Render DOM (FCP & LCP happen here)
    end

    rect rgb(235, 250, 240)
        Note over B,A: SSR Flow (Slower TTFB, Early FCP/LCP)
        B->>C: GET /accounts
        C->>A: GET /api/accounts/primary (internal network)
        A-->>C: JSON payload
        C->>C: Render component tree to HTML
        C-->>B: Full HTML (FCP & LCP can happen now)
        B->>C: Download JS bundle
        B->>B: Hydrate DOM (Interactive now)
    end
```

---

## 7. Advantages and Disadvantages

| Dimension | CSR Pros | CSR Cons | SSR Pros | SSR Cons |
| --- | --- | --- | --- | --- |
| **Performance** | Very fast TTFB; smooth client-side transitions after load | Slow cold load FCP/LCP; client request waterfalls | Fast cold load FCP/LCP; server fetches over fast internal network | Higher TTFB if backend APIs are slow; hydration overhead can delay interactivity |
| **SEO & Previews** | Weak for non-JS crawlers and social link previews | Needs extra prerendering for marketing/SEO pages | Strong SEO out of the box; full HTML for bots/unfurlers | Must manage canonical/dynamic metadata cleanly |
| **Scalability & Cost** | Cheap CDN hosting; zero per-request render CPU | User devices pay CPU cost (hurts low-end phones) | Predictable initial HTML across devices | Requires Node/Edge compute; vulnerable to render-time CPU spikes |
| **Reliability & DX** | Simple static deployment; browser APIs always available | Error handling happens only after JS boots | Can leverage server secrets/env safely; fewer CORS issues | Hydration mismatches; strict separation between server/browser globals |

---

## 8. Common Mistakes (Production Pitfalls & Debugging)

1. **Caching personalized SSR responses at the CDN:** Returning HTTP `200` SSR HTML for `/accounts` with a public `Cache-Control: s-maxage=60` leaks Customer A's balance to Customer B! Always enforce `Cache-Control: private, no-store` on authenticated banking routes.
2. **Hydration mismatches:** Calling `Date.now()`, `Math.random()`, or formatting dates using the server's UTC timezone vs the user's `Asia/Kolkata` timezone causes React hydration warnings and DOM flickering. Always pass explicit locale + `timeZone` or defer client-only formatting to after mount.
3. **Accessing browser globals during SSR:** Calling `window`, `document`, or `localStorage` in render logic crashes the Node server with `ReferenceError: window is not defined`. Guard with `typeof window !== "undefined"` or move into `useEffect` / client-only boundaries.
4. **Slow server-side request waterfalls:** Running `await getProfile()` then `await getAccounts()` then `await getTransactions()` sequentially inflates TTFB dramatically. Use `Promise.all()` (or Streaming SSR with Suspense boundaries — covered in 1.4).
5. **Double fetching after SSR:** Server fetches data, sends HTML, and then client `useEffect` refetches the exact same endpoint on mount, wasting bandwidth and causing visual flicker. Transfer initial state properly (RSC props, React Query dehydration, or Angular `TransferState`).
6. **Memory leaks / cross-request state pollution:** Storing user-specific data in module-level variables (`let currentUser = null`) inside a long-lived Node SSR server shares state across concurrent requests—a severe security vulnerability in fintech apps!

---

## 9. Interview Questions (SDE-2 & Senior SWE)

### Q1 (SDE-2): Why can SSR actually make a page feel *slower* than CSR in some production setups?
**Model Answer:** Two common causes:
1. **Unbounded TTFB:** If the server blocks on slow downstream APIs (e.g., a 1.8s legacy banking microservice) before flushing any bytes, the user stares at a blank screen for nearly 2 seconds—whereas a CSR shell paints immediately with a skeleton.
2. **Uncanny valley (visible but dead UI):** HTML arrives quickly, giving early FCP, but if a massive JS bundle delays hydration, users tap buttons and nothing happens (terrible INP / perceived lag).

### Q2 (SDE-2): How do you prevent sensitive data leaks when using SSR behind a CDN?
**Model Answer:**
- Never rely solely on obscurity; explicitly set `Cache-Control: private, no-store, max-age=0` on authenticated SSR responses.
- Never store per-user data in module-level/global variables in the Node server process.
- Configure CDN rules to bypass caching when `Cookie` / `Authorization` headers are present, and test with automated header assertions in CI.

### Q3 (Senior): You are architecting a digital banking web platform with public landing pages, a real-time account dashboard, and a multi-step transfer/KYC flow. How would you choose between CSR and SSR?
**Model Answer:** I would use a **hybrid route-level rendering strategy**:
- **Public marketing & product pages:** Static/ISR or SSR for SEO, link previews, and sub-1s mobile LCP.
- **Account summary/dashboard:** SSR (ideally Streaming SSR) with `private, no-store` to deliver critical shell/balance over fast server-to-API links while streaming slower widgets (offers, recent analytics) independently.
- **Transfer & KYC flows:** CSR/Client Components for rich form state, client-side validation, camera/document capture, and zero SEO requirement, avoiding unnecessary server render overhead.
- I'd also monitor **TTFB, LCP, INP, and Hydration Errors** per route via RUM so architecture decisions stay data-driven.

### Q4 (Senior): A user reports a React hydration mismatch only around midnight in India (IST). What is the root cause and fix?
**Model Answer:** The SSR server likely runs in UTC while the client browser runs in IST (`UTC+5:30`). Between `18:30 UTC` and `23:59 UTC`, `new Date().toLocaleDateString()` renders yesterday's date on the server and today's date in the client browser. Fix: explicitly pass `timeZone` from user preference/profile on both server and client, serialize ISO timestamps in UTC, or render locale-relative dates in a client-only effect/component with `suppressHydrationWarning` only for minor leaf timestamps.

---

## 10. Practical Assignment

1. **Hands-on Lab:** Complete the TODOs in [`labs/01-rendering/01-csr-vs-ssr`](../../labs/01-rendering/01-csr-vs-ssr/README.md) — a runnable TypeScript simulation that renders the exact same banking account summary via CSR vs SSR, prints timeline metrics (TTFB, FCP/LCP, Interactive time), and demonstrates hydration mismatch + module-scope cross-request leak bugs.
2. **Mini System Design Prompt (answer in chat or your notes):**
   > Your banking app's `/transactions` page currently uses CSR and shows a 2.8s blank/spinner LCP on 4G mobile devices. Users hit it right after login. Propose whether you would migrate it to SSR, what exact caching headers you would enforce, what latency bottleneck could break SSR, and how you would measure success.
