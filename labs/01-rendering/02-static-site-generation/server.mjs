import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DIR = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.join(DIR, "dist");
const PORT = Number(process.env.PORT ?? 3102);
const VERIFY_MODE = process.argv.includes("--verify");

function resolveFile(urlPath) {
  if (urlPath === "/") return path.join(DIST_DIR, "index.html");
  if (urlPath.startsWith("/assets/")) return path.join(DIST_DIR, urlPath);
  const clean = urlPath.replace(/\/+$/, "");
  const indexCandidate = path.join(DIST_DIR, clean, "index.html");
  if (fs.existsSync(indexCandidate)) return indexCandidate;
  return null;
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);
  const filePath = resolveFile(url.pathname);

  if (!filePath || !filePath.startsWith(DIST_DIR) || !fs.existsSync(filePath)) {
    res.writeHead(404, { "Content-Type": "text/plain" });
    res.end("Not found");
    return;
  }

  const ext = path.extname(filePath);
  if (ext === ".js") {
    // Content-hashed JS bundles are safe to cache immutably for 1 year
    res.writeHead(200, {
      "Content-Type": "application/javascript; charset=utf-8",
      "Cache-Control": "public, max-age=31536000, immutable",
    });
  } else {
    // TODO 3 (CRITICAL): HTML URLs do NOT change on deploy!
    // Replace immutable below with: "public, max-age=0, must-revalidate"
    res.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "public, max-age=31536000, immutable",
    });
  }

  fs.createReadStream(filePath).pipe(res);
});

async function runVerify() {
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const assetFiles = fs.readdirSync(path.join(DIST_DIR, "assets"));
  const targets = ["/products/fixed-deposit", `/assets/${assetFiles[0]}`];

  for (const route of targets) {
    const start = performance.now();
    const res = await fetch(`${baseUrl}${route}`);
    const body = await res.text();
    const ttfbMs = Math.round(performance.now() - start);
    const leakedInternalField = body.includes("INTERNAL-DO-NOT-EXPOSE");
    console.log(
      JSON.stringify({
        route,
        status: res.status,
        ttfbMs,
        cacheControl: res.headers.get("cache-control"),
        bytes: Buffer.byteLength(body),
        ...(route.endsWith(".js") ? {} : { leakedInternalField }),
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
    console.log(`Lab 1.2 SSG server running at http://localhost:${PORT}`);
  }
});
