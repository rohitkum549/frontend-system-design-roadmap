# 1.2 Static Site Generation (SSG)

> **Section:** 1. Rendering | **Level:** SDE-2 / Senior SWE | **Primary Stack:** React + Next.js (TS), Angular comparison

---

## 1. What

**Static Site Generation (SSG)** pre-renders application pages into complete **HTML, CSS, and JavaScript files at build time** (in CI/CD), rather than on every incoming HTTP request.

The generated artifacts are deployed directly to a **Content Delivery Network (CDN)** edge. When a user visits the page, the CDN serves the pre-built HTML immediately—zero application server execution, zero database queries at request time.

---

## 2. Why

SSG exists to eliminate redundant per-request computation for pages whose content does not change per user or per second:

- **Ultra-fast TTFB & LCP:** Serving static HTML from the nearest CDN PoP routinely hits **20–80ms TTFB** globally (no cold starts, no server API waterfalls).
- **Massive scalability at near-zero compute cost:** Traffic spikes (e.g., a product launch or RBI repo-rate announcement) hit CDN edge caches instead of your Node.js/API servers.
- **Strong SEO & link previews:** Bots and social crawlers receive full semantic HTML immediately.
- **Reduced attack surface:** No live server runtime executing untrusted query params or touching databases on public marketing routes.

---

## 3. How (Internal Mechanics)

### Build-Time vs Request-Time

1. **Developer pushes code or CMS triggers a rebuild.**
2. **CI/CD Build Phase (`next build` / `ng build`):**
   - Framework enumerates all static routes (including dynamic paths via `generateStaticParams` in Next.js or route lists in Angular).
   - Fetches data once at build time from CMS/APIs/Markdown.
   - Renders each route's component tree into static `.html` (+ serialized payload like RSC payload or JSON data).
   - Outputs content-hashed JS/CSS assets (`app.[hash].js`).
3. **Deploy Phase:** Static bundle is uploaded to CDN edge storage; old deployments remain immutable for instant atomic rollbacks.
4. **Request Phase:**
   - Browser requests `GET /products/fixed-deposits`.
   - Nearest CDN PoP returns cached pre-built HTML immediately (**fast TTFB, fast FCP/LCP**).
   - Browser downloads hashed JS chunks and hydrates interactive islands/widgets (e.g., an FD maturity calculator).

### CSR vs SSR vs SSG Comparison

| Dimension | CSR | SSR | SSG |
| --- | --- | --- | --- |
| **When HTML is built** | In browser (runtime) | On server (per request) | In CI/CD (build time) |
| **TTFB** | Fast (empty shell from CDN) | Slower (waits on APIs + render) | Fastest (full HTML from CDN) |
| **FCP / LCP** | Slow (JS + API waterfall) | Fast | Fastest |
| **Data freshness** | Real-time (fetched now) | Real-time (per request) | Stale until next rebuild |
| **Compute cost** | Low (browser CPU) | High (per-request server) | Lowest (build once, serve N) |
| **Best for** | Logged-in interactive apps | Personalized / real-time SEO | Public marketing, docs, guides |

---

## 4. Real-World Examples

### General Production Examples
- **Documentation & Engineering Blogs:** VitePress (this exact study site!), Next.js docs, Stripe API docs.
- **Marketing & Landing Pages:** Pricing pages, feature announcements, legal/privacy policies, help centers.

### Fintech / Banking Scenario (Modeled for Apps Like Lynqx)
In a digital banking platform, SSG shines for **public, non-personalized, infrequently changing routes**—and is dangerous if misused on dynamic financial data:

- **Great fit for SSG:**
  - Product marketing pages (`/cards/rewards`, `/loans/personal`, `/accounts/savings`)
  - Terms & Conditions, Fee Schedules, Privacy Policies, Regulatory Disclosures
  - Educational Help Center / FAQ articles (`/help/how-to-complete-kyc`)
  - Public calculators whose **shell and SEO content** are static while interactive math runs client-side (FD/EMI calculator)
- **Bad fit for pure SSG:**
  - **Live Interest Rates / FX Conversion Rates** if regulatory updates must appear within seconds (pure SSG requires a rebuild; prefer **ISR** or client-side live fetch with safe fallback).
  - **Authenticated User Dashboards, Balances, Transactions, or KYC Status** — strictly forbidden in SSG because build artifacts are shared across all users!

---

## 5. Implementation

### A. Next.js App Router — Static Route (`force-static`)

```tsx
// app/products/[slug]/page.tsx
import { notFound } from "next/navigation";

interface BankingProduct {
  slug: string;
  title: string;
  summary: string;
  annualRatePercent: number;
  updatedAt: string;
}

// Enforce pure static generation at build time
export const dynamic = "force-static";
// Return 404 for slugs not produced at build time (prevents unexpected runtime SSR)
export const dynamicParams = false;

// Tell Next.js which dynamic routes to pre-render at build time
export async function generateStaticParams() {
  const res = await fetch(`${process.env.CMS_URL}/products`);
  const products: BankingProduct[] = await res.json();

  return products.map((product) => ({
    slug: product.slug,
  }));
}

async function getProduct(slug: string): Promise<BankingProduct | null> {
  const res = await fetch(`${process.env.CMS_URL}/products/${slug}`, {
    // Explicit build-time cache (default static behavior when dynamic="force-static")
    cache: "force-cache",
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`CMS error: ${res.status}`);
  return res.json();
}

export default async function ProductPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const product = await getProduct(slug);

  if (!product) notFound();

  return (
    <main>
      <h1>{product.title}</h1>
      <p>{product.summary}</p>
      <p>
        Indicative Rate: <strong>{product.annualRatePercent}% p.a.</strong>
      </p>
      <small>Last built at: {product.updatedAt}</small>
    </main>
  );
}
```

> **Next.js 15+ Note:** `fetch` is no longer cached by default unless opted into static rendering or `cache: "force-cache"`. Adding `export const dynamic = "force-static"` makes SSG intent explicit and fails the build if someone accidentally adds `cookies()` or `headers()`.

### B. Angular Comparison (Prerendering / SSG)

- In modern **Angular (v17+ / v19 `@angular/ssr`)**, static generation is called **Prerendering**.
- Configure routes explicitly with `RenderMode.Prerender` in `app.routes.server.ts`:
  - `getPrerenderParams` plays the exact same role as Next.js's `generateStaticParams()`.
- Output static HTML files go into `dist/.../browser/`, deployable to any CDN (Cloudflare Pages, S3 + CloudFront, Netlify, GitHub Pages).
- **Key Difference vs Next.js:** With pure static `export` (`output: "export"` in Next.js or `RenderMode.Prerender` in Angular), you cannot mix per-request SSR routes unless you also run a Node/Edge runtime.

---

## 6. Architecture Diagram

```mermaid
flowchart LR
    subgraph Build["Build Time (CI/CD)"]
        G["Git Push / CMS Webhook"] --> B["Static Builder (next build / ng build)"]
        CMS["CMS / Product API"] --> B
        B --> A["Static HTML + Hashed JS/CSS"]
    end

    A --> CDN["Global CDN Edge"]

    subgraph Runtime["Request Time (Zero Server Compute)"]
        U["User Browser (India / Global)"] -->|"GET /products/fixed-deposits"| CDN
        CDN -->|"20-80ms TTFB (Pre-built HTML)"| U
        U -->|"Hydrate Interactive Calculator"| U
    end
```

---

## 7. Advantages and Disadvantages

| Advantages | Disadvantages |
| --- | --- |
| **Best possible TTFB & LCP** via CDN edge delivery | **Stale data problem:** Content stays frozen until next rebuild/redeploy |
| **Cheapest hosting & infinite read scale** (handles spikes effortlessly) | **Slow build times** when scaling to 10k–100k+ dynamic pages |
| **High reliability & instant rollback** (immutable versioned builds) | **Not suitable for personalized/authenticated data** (no per-user HTML) |
| **Strong SEO & link previews** out of the box | **External API coupling during build:** If CMS goes down, CI builds fail |
| **Minimal runtime security surface** (no request-time DB hits) | **Re-render blast radius:** Fixing a 1-word typo in a header may rebuild the whole site |

---

## 8. Common Mistakes (Production Pitfalls & Debugging)

1. **Wrong `Cache-Control` on HTML vs hashed assets:**
   - **Correct:** Hashed JS/CSS (`/assets/app.8f3a1.js`) → `public, max-age=31536000, immutable`.
   - **Correct:** Static HTML (`/products/savings.html`) → `public, max-age=0, must-revalidate` (or short `s-maxage` + purge) so browsers always pick up the *new* HTML referencing the *new* asset hashes!
   - **Bug:** Putting `immutable` on `index.html` locks users onto an outdated deployment for up to a year.
2. **Stale regulatory/pricing disclosures in fintech:** A bank changes FD rates or compliance disclaimers in the CMS, nobody wired a webhook rebuild (or ISR), and customers legally see old rates for days.
3. **Unbounded build-time API concurrency:** Pre-rendering 5,000 product/branch pages in parallel slams the CMS with 5,000 simultaneous requests, triggering `429 Too Many Requests` and failing deployments. Throttle build-time fetches or paginate/cache responses.
4. **Build failures from missing runtime secrets or browser globals:** Code assumes `window` exists during static build or depends on `cookies()`/`headers()`, breaking CI or silently switching the route from static to dynamic SSR.
5. **Accidentally embedding sensitive fields in serialized props:** Passing a full internal API object into a static page leaks internal IDs, drafts, or unlaunched product rates in the public HTML `<script>` payload! Always map to an explicit public DTO.
6. **Skewed assets during rolling deploys:** User A loads old `index.html` mid-deploy, then clicks a lazy-loaded route whose old JS chunk was deleted from S3/CDN (`ChunkLoadError`). Keep previous hashed assets during a retention window or use atomic CDN deploys.

---

## 9. Interview Questions (SDE-2 & Senior SWE)

### Q1 (SDE-2): Why shouldn't you put `Cache-Control: public, max-age=31536000, immutable` on SSG HTML files?
**Model Answer:** Only **content-hashed** assets (like `main.a1b2c3.js`) should be cached with `immutable`, because changing the code changes the filename. HTML entrypoints keep stable URLs (like `/products/savings`). If HTML is cached as `immutable` for a year, returning users never fetch the updated HTML pointing to the new JS/CSS hashes, causing stale content and broken releases. Use `max-age=0, must-revalidate` (with ETag/304) or short edge `s-maxage` with automated cache invalidation on deploy.

### Q2 (SDE-2): How does a static marketing site handle dynamic interactive widgets like an EMI / FD maturity calculator?
**Model Answer:** The page shell, copy, SEO metadata, schema markup, and default layout are generated via **SSG** at build time. The interactive calculator ships as a lightweight **Client Component / hydrated island** that runs calculations purely in the browser (or calls a public rate API if rates must be live), preserving instant LCP and zero server load for page views.

### Q3 (Senior): Your fintech company has 12,000 SEO pages (city-wise bank branches + loan guides). Build times hit 38 minutes in CI, blocking urgent hotfixes. How do you fix this?
**Model Answer:** Three layered strategies:
1. **Tiered pre-rendering (SSG → On-Demand ISR):** Pre-render only the top ~500 high-traffic pages at build time (`generateStaticParams`); let the remaining 11,500 generate lazily on first visit and cache at the edge (**covered in 1.3 ISR**).
2. **Decouple deploys from content:** Move branch/rate updates out of full code rebuilds into webhook-driven targeted revalidation or versioned JSON feeds.
3. **Build-time caching & concurrency limits:** Add request deduplication/batching against the CMS so CI doesn't re-fetch shared header/footer/taxonomy payloads 12,000 times, and cap parallel fetches to prevent `429` errors.

### Q4 (Senior): What happens if a new developer adds `cookies()` inside a shared layout on a site meant to be statically exported?
**Model Answer:** In Next.js App Router, reading `cookies()` or `headers()` opts the entire route segment (and its children) out of static generation into dynamic per-request rendering. With `output: "export"` or `export const dynamic = "force-static"`, the build fails loudly—which is desirable as a guardrail in CI. In hybrid deployments, it silently degrades a fast CDN-cached route into a slower Node/Edge SSR route, raising TTFB and compute cost. Catch this via build output inspection (`○` Static vs `ƒ` Dynamic) and CI checks.

---

## 10. Practical Assignment

1. **Hands-on Lab:** Complete the TODOs in [`labs/01-rendering/02-static-site-generation`](../../labs/01-rendering/02-static-site-generation/README.md) — a zero-dependency Node 22 static builder + edge-header server that generates real `.html` files into `dist/`, measures build time vs serving TTFB, and catches intentional cache-header & DTO leak bugs.
2. **Mini System Design Prompt (answer in chat or your notes):**
   > Your digital banking platform wants to launch **200 public product pages** (FD, RD, Personal Loan, Credit Cards) plus a **live daily FX rates banner** and a **logged-in Pre-Approved Offer card**. Design the exact rendering & caching strategy for each piece (SSG vs CSR vs SSR), including what `Cache-Control` header belongs on the HTML vs JS chunks and what happens when compliance updates a fee schedule.
