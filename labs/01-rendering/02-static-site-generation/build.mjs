import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DIR = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.join(DIR, "dist");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Mock CMS API representing public + internal-only product fields
const MOCK_CMS_PRODUCTS = [
  {
    slug: "fixed-deposit",
    title: "Fixed Deposit",
    summary: "Guaranteed returns with flexible tenures from 7 days to 10 years.",
    annualRatePercent: 7.25,
    minDeposit: 10000,
    internalRiskNote: "INTERNAL-DO-NOT-EXPOSE: Margin review scheduled Q1",
    upcomingUnannouncedRate: 7.5,
  },
  {
    slug: "savings-account",
    title: "Zero-Balance Savings Account",
    summary: "Instant digital KYC onboarding with daily interest payout.",
    annualRatePercent: 3.5,
    minDeposit: 0,
    internalRiskNote: "INTERNAL-DO-NOT-EXPOSE: CAC threshold exceeded",
    upcomingUnannouncedRate: 3.75,
  },
  {
    slug: "rewards-card",
    title: "Everyday Rewards Credit Card",
    summary: "Earn 2% cashback on groceries, transit, and utility bills.",
    annualRatePercent: 36.0,
    minDeposit: 0,
    internalRiskNote: "INTERNAL-DO-NOT-EXPOSE: Fraud rule v4 pending",
    upcomingUnannouncedRate: 34.5,
  },
];

async function fetchProductFromCms(slug) {
  await sleep(220); // Simulated CMS latency at build time
  return MOCK_CMS_PRODUCTS.find((p) => p.slug === slug) ?? null;
}

// TODO 1 (SECURITY): Return ONLY public fields so internal CMS notes never leak into HTML!
function toPublicProductDto(product) {
  return product;
  /* Fix:
  return {
    slug: product.slug,
    title: product.title,
    summary: product.summary,
    annualRatePercent: product.annualRatePercent,
    minDeposit: product.minDeposit,
  };
  */
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function buildClientEstimatorScript() {
  const code = `
(function () {
  var el = document.getElementById("calc-btn");
  if (!el) return;
  var dataNode = document.getElementById("__INITIAL_DATA__");
  var product = JSON.parse(dataNode.textContent);
  el.addEventListener("click", function () {
    var principal = Number(document.getElementById("principal").value || 0);
    var estimated = Math.round(principal * (1 + product.annualRatePercent / 100));
    document.getElementById("calc-result").textContent =
      "1-year illustrative value at " + product.annualRatePercent + "% p.a.: ₹" + estimated.toLocaleString("en-IN");
  });
})();
`.trim();
  const hash = crypto.createHash("sha256").update(code).digest("hex").slice(0, 8);
  return { filename: `calc.${hash}.js`, code };
}

function renderProductHtml(publicProduct, builtAtIso, assetFilename) {
  const safeJson = JSON.stringify(publicProduct).replaceAll("<", "\\u003c");
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(publicProduct.title)} | Lynqx Demo (SSG)</title>
    <style>
      body { font-family: system-ui, sans-serif; max-width: 720px; margin: 2rem auto; padding: 0 1rem; line-height: 1.5; }
      .card { border: 1px solid #d0d7de; border-radius: 10px; padding: 1.25rem; margin-top: 1rem; }
      input, button { padding: 0.45rem 0.75rem; margin-right: 0.5rem; }
      small { color: #57606a; }
    </style>
  </head>
  <body>
    <nav><a href="/">← All Products</a></nav>
    <article class="card">
      <h1>${escapeHtml(publicProduct.title)}</h1>
      <p>${escapeHtml(publicProduct.summary)}</p>
      <p><strong>Indicative Rate:</strong> ${escapeHtml(publicProduct.annualRatePercent)}% p.a.</p>
      <p><small>Pre-rendered at build time: ${escapeHtml(builtAtIso)}</small></p>
      <hr />
      <h2>Quick Estimator (Client-Side Island)</h2>
      <label for="principal">Amount (₹):</label>
      <input id="principal" type="number" value="50000" min="0" />
      <button id="calc-btn" type="button">Estimate 1-Year Value</button>
      <p id="calc-result"></p>
    </article>
    <script id="__INITIAL_DATA__" type="application/json">${safeJson}</script>
    <script src="/assets/${assetFilename}" defer></script>
  </body>
</html>`;
}

async function build() {
  const start = performance.now();
  fs.rmSync(DIST_DIR, { recursive: true, force: true });
  fs.mkdirSync(path.join(DIST_DIR, "assets"), { recursive: true });

  const builtAtIso = new Date().toISOString();
  const asset = buildClientEstimatorScript();
  fs.writeFileSync(path.join(DIST_DIR, "assets", asset.filename), asset.code, "utf8");

  // TODO 2: Batch CMS fetches with Promise.all instead of sequential await to speed up CI builds!
  const publicProducts = [];
  for (const item of MOCK_CMS_PRODUCTS) {
    const rawProduct = await fetchProductFromCms(item.slug);
    const publicProduct = toPublicProductDto(rawProduct);
    publicProducts.push(publicProduct);

    const outDir = path.join(DIST_DIR, "products", publicProduct.slug);
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(
      path.join(outDir, "index.html"),
      renderProductHtml(publicProduct, builtAtIso, asset.filename),
      "utf8"
    );
  }

  const indexLinks = publicProducts
    .map((p) => `<li><a href="/products/${p.slug}">${escapeHtml(p.title)}</a> — ${p.annualRatePercent}% p.a.</li>`)
    .join("");

  fs.writeFileSync(
    path.join(DIST_DIR, "index.html"),
    `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8" /><title>Lab 1.2: SSG Products</title></head>
  <body style="font-family: system-ui, sans-serif; max-width: 720px; margin: 2rem auto; padding: 0 1rem;">
    <h1>Lab 1.2: Static Site Generation (SSG)</h1>
    <p>All pages below were pre-rendered at build time (${escapeHtml(builtAtIso)}):</p>
    <ul>${indexLinks}</ul>
  </body>
</html>`,
    "utf8"
  );

  const buildTimeMs = Math.round(performance.now() - start);
  console.log(
    JSON.stringify({
      event: "ssg_build_complete",
      pagesGenerated: publicProducts.length + 1,
      hashedAsset: `/assets/${asset.filename}`,
      buildTimeMs,
    })
  );
}

build().catch((err) => {
  console.error(err);
  process.exit(1);
});
