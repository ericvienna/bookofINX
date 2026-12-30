import directory from "./data/official-directory.json";
import suspectedLocal from "virtual:suspected";

const HOMOGLYPHS = {
  а: "a",
  е: "e",
  о: "o",
  р: "p",
  с: "c",
  у: "y",
  х: "x",
  і: "i",
  ї: "i",
 ӏ: "l",
  ο: "o",
  ι: "i",
  ν: "v",
};

export function defang(value) {
  return String(value)
    .replaceAll("https://", "hxxps://")
    .replaceAll("http://", "hxxp://")
    .replaceAll(".", "[.]");
}

function fold(value) {
  return [...value.toLowerCase()]
    .map((ch) => HOMOGLYPHS[ch] || ch)
    .join("")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "");
}

function skeleton(value) {
  return fold(value)
    .replace(/0/g, "o")
    .replace(/1/g, "i")
    .replace(/3/g, "e")
    .replace(/4/g, "a")
    .replace(/5/g, "s")
    .replace(/[^a-z0-9]/g, "");
}

function levenshtein(a, b) {
  const rows = a.length + 1;
  const cols = b.length + 1;
  const grid = Array.from({ length: rows }, () => new Array(cols).fill(0));
  for (let i = 0; i < rows; i += 1) grid[i][0] = i;
  for (let j = 0; j < cols; j += 1) grid[0][j] = j;
  for (let i = 1; i < rows; i += 1) {
    for (let j = 1; j < cols; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      grid[i][j] = Math.min(grid[i - 1][j] + 1, grid[i][j - 1] + 1, grid[i - 1][j - 1] + cost);
    }
  }
  return grid[a.length][b.length];
}

function stripHost(host) {
  return host.toLowerCase().replace(/\.$/, "").replace(/^www\./, "");
}

function parseInput(raw) {
  const text = raw.trim();
  if (!text) return { kind: "empty" };

  if (/^0x[a-fA-F0-9]{40}$/.test(text)) {
    return { kind: "contract", value: text.toLowerCase() };
  }

  const handleMatch = text.match(/^@?([A-Za-z0-9_]{1,30})$/);
  if (handleMatch && !text.includes(".")) {
    return { kind: "handle", value: handleMatch[1].toLowerCase(), raw: handleMatch[1] };
  }

  let urlText = text;
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(urlText)) urlText = `https://${urlText}`;
  try {
    const url = new URL(urlText);
    const host = stripHost(url.hostname);
    const path = url.pathname.replace(/\/+$/, "") || "";
    if ((host === "x.com" || host === "twitter.com") && /^\/[A-Za-z0-9_]+$/.test(path)) {
      return { kind: "handle", value: path.slice(1).toLowerCase(), raw: path.slice(1), host, path };
    }
    return { kind: "url", host, path: path.toLowerCase(), href: text };
  } catch {
    return { kind: "unknown", value: text };
  }
}

function officialHandle(handle) {
  return directory.xAccounts.find((item) => item.handle === handle);
}

function officialContract(address) {
  return directory.contracts.find((item) => item.address === address);
}

function officialUrl(host, path) {
  const exact = directory.urls.find((item) => item.host === host && (item.path === path || path.startsWith(`${item.path}/`)));
  if (exact) return exact;
  const hostHit = directory.hosts.find((item) => item.host === host);
  if (hostHit && (!path || path === "")) return hostHit;
  if (hostHit && path) return { ...hostHit, source: `${hostHit.source}. Path is not a listed official page.` , pathListed: false };
  return null;
}

function nearOfficial(candidate, pool) {
  const folded = fold(candidate);
  const skel = skeleton(candidate);
  let best = null;
  for (const item of pool) {
    const target = item.value;
    const distance = levenshtein(folded, target);
    const skelMatch = Boolean(skel) && skel === skeleton(target) && folded !== target;
    const close = distance > 0 && distance <= (target.length <= 6 ? 1 : 2);
    const targetSkel = skeleton(target);
    const suffixTrick =
      targetSkel.length >= 6 &&
      /(?:^|[-_])(?:nft|official)$|nft$|official$/.test(folded) &&
      skel.startsWith(targetSkel);
    const hyphenTrick =
      folded.includes("-") &&
      targetSkel.length >= 6 &&
      (skel === targetSkel || skel.startsWith(targetSkel));
    if (skelMatch || close || suffixTrick || hyphenTrick) {
      if (!best || distance < best.distance) best = { item, distance, skelMatch };
    }
  }
  return best;
}

function officialFamily(host) {
  return directory.hosts.some((item) => host === item.host || host.endsWith(`.${item.host}`));
}

function embeddedOfficialHost(host) {
  if (officialFamily(host)) return null;
  const labels = host.split(".");
  for (const item of directory.hosts) {
    const parts = item.host.split(".");
    for (let i = 0; i <= labels.length - parts.length; i += 1) {
      if (labels.slice(i, i + parts.length).join(".") === item.host) return item.host;
    }
  }
  return null;
}

function brandOnWrongHost(host) {
  if (officialFamily(host)) return null;
  const brands = [
    ...directory.hosts.map((item) => item.host.split(".")[0]),
    ...directory.xAccounts.map((item) => item.handle),
  ].filter((label) => label.length >= 6);
  for (const label of host.split(".")) {
    const folded = fold(label);
    const skel = skeleton(label);
    for (const brand of brands) {
      if (folded === brand || (skel && skel === skeleton(brand))) return brand;
    }
  }
  return null;
}

function hasPunycode(host) {
  return host.split(".").some((part) => part.startsWith("xn--"));
}

function hasHomoglyph(raw) {
  return [...raw].some((ch) => HOMOGLYPHS[ch] || ch.charCodeAt(0) > 127);
}

export function checkValue(raw, suspected = null) {
  const parsed = parseInput(raw);
  if (parsed.kind === "empty") {
    return { verdict: "EMPTY", detail: "Paste a URL, domain, X handle, or 0x contract." };
  }

  if (parsed.kind === "contract") {
    const hit = officialContract(parsed.value);
    if (hit) {
      return { verdict: "OFFICIAL", detail: `${hit.label}. Source: ${hit.source}` };
    }
    return { verdict: "NOT ON THE OFFICIAL LIST", detail: "Treat with caution. Check quirkies.io." };
  }

  if (parsed.kind === "handle") {
    const hit = officialHandle(parsed.value);
    if (hit && !hasHomoglyph(parsed.raw || parsed.value)) {
      return { verdict: "OFFICIAL", detail: `${hit.label}. Source: ${hit.source}` };
    }
    const near = nearOfficial(parsed.value, directory.xAccounts.map((item) => ({ value: item.handle, source: item.source, label: item.label })));
    if (near || hasHomoglyph(parsed.raw || "")) {
      return {
        verdict: "LOOKALIKE: likely impersonation",
        detail: near ? `Near ${near.item.label}. Do not trust it.` : "Homoglyph or odd characters. Do not trust it.",
        defanged: defang(`@${parsed.value}`),
      };
    }
    if (suspected?.handles?.includes(parsed.value)) {
      return {
        verdict: "LOOKALIKE: likely impersonation",
        detail: "This handle is on the unpublished suspected list for this build. Treat it as suspected.",
        defanged: defang(`@${parsed.value}`),
      };
    }
    return { verdict: "NOT ON THE OFFICIAL LIST", detail: "Treat with caution. Check quirkies.io." };
  }

  if (parsed.kind === "url") {
    if (hasPunycode(parsed.host) || hasHomoglyph(parsed.host)) {
      return {
        verdict: "LOOKALIKE: likely impersonation",
        detail: "Punycode or lookalike characters in the host.",
        defanged: defang(parsed.host),
      };
    }
    const hit = officialUrl(parsed.host, parsed.path);
    if (hit && hit.pathListed !== false) {
      return { verdict: "OFFICIAL", detail: `Source: ${hit.source}` };
    }
    const pool = [
      ...directory.hosts.map((item) => ({ value: item.host, source: item.source })),
      ...directory.hosts.map((item) => ({ value: item.host.split(".")[0], source: item.source })),
    ];
    const label = parsed.host.split(".")[0];
    const near = nearOfficial(parsed.host, pool) || nearOfficial(label, pool);
    const embedded = embeddedOfficialHost(parsed.host);
    const brand = brandOnWrongHost(parsed.host);
    if (near || embedded || brand) {
      const reason = embedded
        ? `Official name ${embedded} is sitting on a different host.`
        : brand
          ? `Brand name ${brand} is not on the official host.`
          : `Near an official name (${near.item.value}).`;
      return {
        verdict: "LOOKALIKE: likely impersonation",
        detail: `${reason} Do not open it from this result.`,
        defanged: defang(parsed.href || parsed.host),
      };
    }
    if (suspected?.hosts?.includes(parsed.host)) {
      return {
        verdict: "LOOKALIKE: likely impersonation",
        detail: "This host is on the unpublished suspected list for this build. Treat it as suspected.",
        defanged: defang(parsed.href || parsed.host),
      };
    }
    if (hit && hit.pathListed === false) {
      return {
        verdict: "NOT ON THE OFFICIAL LIST",
        detail: `${hit.source} Treat the path with caution. Check quirkies.io.`,
        defanged: defang(parsed.href || parsed.host),
      };
    }
    return {
      verdict: "NOT ON THE OFFICIAL LIST",
      detail: "Treat with caution. Check quirkies.io.",
      defanged: defang(parsed.href || parsed.host),
    };
  }

  return { verdict: "NOT ON THE OFFICIAL LIST", detail: "Could not read that as a URL, handle, or contract. Check quirkies.io." };
}

function loadSuspected() {
  if (!__SHOW_SUSPECTED__) return null;
  return suspectedLocal;
}

function addText(parent, tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.textContent = text;
  parent.append(node);
  return node;
}

export function mountChecker(root) {
  if (!root) return;
  root.replaceChildren();

  addText(root, "p", "kicker", "The Watch Post");
  addText(root, "h2", "", "The Checker");
  addText(
    root,
    "p",
    "",
    "Paste a URL, domain, X handle, or 0x contract. The check stays in this browser. The pasted address is never fetched.",
  );

  const label = addText(root, "label", "checker-label", "What should be checked");
  label.htmlFor = "checker-input";

  const input = document.createElement("textarea");
  input.id = "checker-input";
  input.className = "checker-input";
  input.rows = 3;
  input.spellcheck = false;
  input.placeholder = "quirkies.io or @quirkiesnft or a 0x contract";
  root.append(input);

  const button = document.createElement("button");
  button.type = "button";
  button.id = "checker-run";
  button.className = "checker-run";
  button.textContent = "Check";
  root.append(button);

  const result = document.createElement("div");
  result.id = "checker-result";
  result.className = "rule-card";
  result.hidden = true;
  root.append(result);

  addText(
    root,
    "p",
    "cite",
    "Official means it is on the holder-run directory drawn from the Q2 official list. It is not a guarantee from Quirkies.",
  );

  function run() {
    const outcome = checkValue(input.value, loadSuspected());
    result.hidden = false;
    result.replaceChildren();
    const kind = outcome.verdict.startsWith("OFFICIAL")
      ? "official"
      : outcome.verdict.startsWith("LOOKALIKE")
        ? "lookalike"
        : "caution";
    addText(result, "p", `verdict verdict-${kind}`, outcome.verdict);
    addText(result, "p", "", outcome.detail);
    if (outcome.defanged) addText(result, "p", "contract", outcome.defanged);
  }

  button.addEventListener("click", run);
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      run();
    }
  });
}
