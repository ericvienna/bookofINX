import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig } from "vite";

const localSuspected = resolve("src/data/suspected.local.json");
const wantsSuspected = process.env.SHOW_SUSPECTED === "true";
const showSuspected = wantsSuspected && existsSync(localSuspected);

if (wantsSuspected && !showSuspected) {
  throw new Error(
    "SHOW_SUSPECTED=true requires src/data/suspected.local.json. That file stays local and is never committed.",
  );
}

const csp = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "font-src 'self'",
  "img-src 'self' data:",
  "connect-src 'self' https://cloudflare-eth.com https://ethereum.publicnode.com https://1rpc.io/eth",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join("; ");

function suspectedPlugin() {
  return {
    name: "suspected-local",
    resolveId(id) {
      if (id === "virtual:suspected") return "\0virtual:suspected";
      return null;
    },
    load(id) {
      if (id !== "\0virtual:suspected") return null;
      if (!showSuspected) return "export default null;";
      const parsed = JSON.parse(readFileSync(localSuspected, "utf8"));
      return `export default ${JSON.stringify(parsed)};`;
    },
  };
}

function sriPlugin() {
  return {
    name: "sri",
    apply: "build",
    closeBundle() {
      const indexPath = resolve("dist/index.html");
      let html = readFileSync(indexPath, "utf8");
      html = html.replace(/<(script|link)\b[^>]*>/g, (full) => {
        const asset = full.match(/\b(?:src|href)="(\.\/assets\/[^"]+)"/);
        if (!asset || /\sintegrity=/.test(full)) return full;
        const file = resolve("dist", asset[1].replace(/^\.\//, ""));
        const digest = createHash("sha384").update(readFileSync(file)).digest("base64");
        const cleaned = full.replace(/\s+crossorigin(?:=(?:"[^"]*"|'[^']*'|[^\s>]+))?/g, "");
        return cleaned.replace(/>$/, ` integrity="sha384-${digest}" crossorigin="anonymous">`);
      });
      writeFileSync(indexPath, html);
    },
  };
}

// The dev server injects stylesheets as inline <style> tags, which the page's CSP blocks.
// Allow them while developing only; the built page keeps the strict policy.
function devStylesPlugin() {
  return {
    name: "dev-inline-styles",
    apply: "serve",
    transformIndexHtml(html) {
      return html.replace("style-src 'self';", "style-src 'self' 'unsafe-inline';");
    },
  };
}

export default defineConfig({
  base: "./",
  plugins: [suspectedPlugin(), sriPlugin(), devStylesPlugin()],
  define: {
    __SHOW_SUSPECTED__: JSON.stringify(showSuspected),
  },
  build: {
    assetsInlineLimit: 0,
  },
  preview: {
    headers: {
      "Content-Security-Policy": csp,
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
    },
  },
});
