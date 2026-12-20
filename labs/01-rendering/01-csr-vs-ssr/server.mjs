import http from "node:http";

const PORT = Number(process.env.PORT ?? 3101);
const VERIFY_MODE = process.argv.includes("--verify");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Mock internal banking services (latency in ms)
async function fetchAccount(userId = "usr_101") {
  await sleep(300);
  return {
    userId,
    accountId: "XXXX-4821",
    holder: "Aarav Sharma (Mock)",
    currency: "INR",
    balance: 148250.75,
    generatedAtIso: new Date().toISOString(),
  };
}

async function fetchTransactions(userId = "usr_101") {
  await sleep(450);
  return [
    { id: "txn_1", merchant: "Metro Transit", amount: -120, status: "SETTLED" },
    { id: "txn_2", merchant: "Salary Credit", amount: 95000, status: "SETTLED" },
    { id: "txn_3", merchant: "Cloud Hosting", amount: -2450, status: "PENDING" },
  ];
}

// TODO 3: Pass an explicit timeZone (e.g., "Asia/Kolkata") so server & client match!
function formatTimestamp(isoString) {
  return new Date(isoString).toLocaleString("en-IN", {
    // timeZone: "Asia/Kolkata", // <-- Uncomment for deterministic SSR/client formatting
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function renderAccountMarkup(account, transactions, formattedTime) {
  const rows = transactions
    .map(
      (tx) =>
        `<li><strong>${escapeHtml(tx.merchant)}</strong> — ${tx.amount < 0 ? "-" : "+"}₹${Math.abs(tx.amount).toLocaleString("en-IN")} <em>(${escapeHtml(tx.status)})</em></li>`
    )
    .join("");

  return `
    <section id="account-card">
      <h2>Account ${escapeHtml(account.accountId)}</h2>
      <p>Holder: ${escapeHtml(account.holder)}</p>
      <p><strong>Balance: ₹${account.balance.toLocaleString("en-IN")}</strong></p>
      <p id="timestamp">As of: ${escapeHtml(formattedTime)}</p>
      <h3>Recent Transactions</h3>
      <ul>${rows}</ul>
      <button id="refresh-btn" type="button">Test Interactivity (Hydration Check)</button>
      <p id="interactive-status"></p>
    </section>
  `;
}

function baseLayout(title, body, script = "") {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(title)}</title>
    <style>
      body { font-family: system-ui, sans-serif; max-width: 720px; margin: 2rem auto; padding: 0 1rem; line-height: 1.5; }
      nav a { margin-right: 1rem; }
      #account-card { border: 1px solid #d0d7de; border-radius: 10px; padding: 1.25rem; margin-top: 1rem; }
      button { padding: 0.5rem 0.9rem; cursor: pointer; }
      code { background: #f6f8fa; padding: 0.1rem 0.3rem; border-radius: 4px; }
    </style>
  </head>
  <body>
    <nav>
      <a href="/">Index</a>
      <a href="/csr">CSR Demo</a>
      <a href="/ssr">SSR Demo</a>
    </nav>
    <h1>${escapeHtml(title)}</h1>
    ${body}
    ${script ? `<script>${script}</script>` : ""}
  </body>
</html>`;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);

  if (url.pathname === "/") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(
      baseLayout(
        "Lab 1.1: CSR vs SSR",
        `<p>Open DevTools → Network &amp; compare:</p>
         <ul>
           <li><a href="/csr">/csr</a> — Fast TTFB HTML shell, fetches data only after JS executes.</li>
           <li><a href="/ssr">/ssr</a> — Slower TTFB, full HTML arrives immediately, then hydrates click handler.</li>
         </ul>
         <p>Check <code>server.mjs</code> for TODO 1, TODO 2, and TODO 3.</p>`
      )
    );
    return;
  }

  if (url.pathname === "/api/dashboard") {
    const [account, transactions] = await Promise.all([
      fetchAccount(),
      fetchTransactions(),
    ]);
    res.writeHead(200, {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "private, no-store, max-age=0",
    });
    res.end(JSON.stringify({ account, transactions }));
    return;
  }

  if (url.pathname === "/csr") {
    const html = baseLayout(
      "CSR Account Summary",
      `<div id="root"><p>Loading account data on client...</p></div>`,
      `
      const start = performance.now();
      fetch("/api/dashboard")
        .then((r) => r.json())
        .then(({ account, transactions }) => {
          const rows = transactions
            .map((tx) => "<li><strong>" + tx.merchant + "</strong> — " + (tx.amount < 0 ? "-" : "+") + "₹" + Math.abs(tx.amount).toLocaleString("en-IN") + " <em>(" + tx.status + ")</em></li>")
            .join("");
          document.getElementById("root").innerHTML =
            '<section id="account-card">' +
              '<h2>Account ' + account.accountId + '</h2>' +
              '<p>Holder: ' + account.holder + '</p>' +
              '<p><strong>Balance: ₹' + account.balance.toLocaleString("en-IN") + '</strong></p>' +
              '<p>Rendered on client in ~' + Math.round(performance.now() - start) + 'ms after JS start</p>' +
              '<h3>Recent Transactions</h3><ul>' + rows + '</ul>' +
              '<button id="refresh-btn" type="button">Test Interactivity</button>' +
              '<p id="interactive-status"></p>' +
            '</section>';
          document.getElementById("refresh-btn").addEventListener("click", () => {
            document.getElementById("interactive-status").textContent = "Interactive immediately after CSR mount!";
          });
        });
      `
    );
    res.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "public, max-age=300",
    });
    res.end(html);
    return;
  }

  if (url.pathname === "/ssr") {
    const renderStart = Date.now();

    // TODO 2: Eliminate this server-side request waterfall using Promise.all!
    const account = await fetchAccount();
    const transactions = await fetchTransactions();

    const serverRenderMs = Date.now() - renderStart;
    const formattedTime = formatTimestamp(account.generatedAtIso);
    const markup =
      renderAccountMarkup(account, transactions, formattedTime) +
      `<p><em>Server render + API time: ${serverRenderMs}ms</em></p>`;

    const hydrationScript = `
      const serverTs = ${JSON.stringify(formattedTime)};
      const clientTs = new Date(${JSON.stringify(account.generatedAtIso)}).toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata",
        dateStyle: "medium",
        timeStyle: "short",
      });
      if (serverTs !== clientTs) {
        console.warn("HYDRATION MISMATCH!", { serverTs, clientTs });
      }
      document.getElementById("refresh-btn").addEventListener("click", () => {
        document.getElementById("interactive-status").textContent =
          "Hydrated! Server & client timestamps match: " + (serverTs === clientTs);
      });
    `;

    // TODO 1 (CRITICAL): Change this unsafe header to prevent CDN data leaks across users!
    res.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "public, max-age=60",
    });
    res.end(baseLayout("SSR Account Summary", markup, hydrationScript));
    return;
  }

  res.writeHead(404, { "Content-Type": "text/plain" });
  res.end("Not found");
});

async function runVerify() {
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  for (const route of ["/csr", "/ssr"]) {
    const start = performance.now();
    const res = await fetch(`${baseUrl}${route}`);
    const body = await res.text();
    const ttfbMs = Math.round(performance.now() - start);
    const hasBalanceInHtml = body.includes("1,48,250.75") || body.includes("148,250.75");
    console.log(
      JSON.stringify({
        route,
        status: res.status,
        ttfbMs,
        cacheControl: res.headers.get("cache-control"),
        hasBalanceInInitialHtml: hasBalanceInHtml,
        htmlBytes: Buffer.byteLength(body),
      })
    );
  }
  server.close();
}

server.listen(VERIFY_MODE ? 0 : PORT, "127.0.0.1", () => {
  if (VERIFY_MODE) {
    runVerify().catch((err) => {
      console.error(err);
      process.exit(1);
    });
  } else {
    console.log(`Lab 1.1 running at http://localhost:${PORT}`);
  }
});
