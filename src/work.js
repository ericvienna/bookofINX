// The Work index: a scroll menu whose panels are terminal readouts that type as each row
// arrives. Every value comes from the committed record file; nothing here is invented.
import record from "./data/record.json";
import { mountScrollData } from "./scroll-data/scroll-data.js";

const short = (hex) => `${hex.slice(0, 6)}…${hex.slice(-4)}`;
const pad = (text, width) => String(text).padEnd(width, " ");

function identityLines() {
  const c = record.character;
  return [
    ["cmd", "whoami"],
    ["out", `${pad("name", 10)}${c.name}`],
    ["out", `${pad("token", 10)}${c.token} · ${c.type}`],
    ["out", `${pad("agent", 10)}#${c.agentId} on the ERC-8004 registry ${short(c.identityRegistry)}`],
    ["cmd", "binding            # ERC-8217"],
    ["ok", `agent #${c.agentId} → token 1030 on ${short(c.inxContract)}`],
    ["cmd", "wallet             # ERC-6551"],
    ["ok", short(c.wallet6551)],
    ["cmd", "wake"],
    ["ok", `tx ${short(c.wake.tx)} · block ${c.wake.block.toLocaleString("en-US")}`],
    ["dim", c.wake.when],
  ];
}

function recordLines() {
  const lines = [["cmd", "log --all"]];
  for (const entry of record.entries) {
    const state = entry.status === "anchored" ? "ANCHORED" : entry.status === "approved" ? "APPROVED" : "DRAFT";
    lines.push([entry.status === "draft" ? "out" : "ok", `#${entry.id}  ${pad(state, 9)} ${entry.title.replace(/ INTERNAL$/, "")}`]);
    lines.push(["dim", `      sha256 ${short(entry.sha256)}  ${entry.date}`]);
  }
  const anchored = record.entries.filter((entry) => entry.status === "anchored").length;
  const drafts = record.entries.filter((entry) => entry.status === "draft").length;
  lines.push(["cmd", "status"]);
  lines.push(["out", `${anchored} anchored on-chain · ${drafts} drafts awaiting the owner`]);
  const batch = record.achievements.find((item) => item.id === "batch");
  if (batch) lines.push(["dim", batch.detail]);
  return lines;
}

const PANELS = {
  binding: identityLines,
  record: recordLines,
  watch: () => [
    ["cmd", "watch --check <link or handle>"],
    ["out", "runs in this tab. nothing is sent."],
    ["out", "no wallet. no signature. no keys."],
    ["cmd", "watch --rule"],
    ["ok", "evidence before accusation"],
    ["dim", "suspected names stay off this page"],
  ],
  lore: () => [
    ["cmd", "ls book/"],
    ["out", "prologue        the split, and the blade"],
    ["out", "book-i          Sun Tzu, The Art of War"],
    ["out", "book-ii         Musashi, The Book of Five Rings"],
    ["out", "book-iii        chronicle of the INX"],
    ["out", "fan-theories    labeled, not canon"],
    ["out", "proposals       Ronin's story layer"],
    ["out", "codex           rules of the watch"],
  ],
  builds: () => [
    ["cmd", "ls builds/"],
    ["dim", "(empty)"],
    ["out", "nothing public yet."],
    ["out", "what ships gets a hash and a line in the record."],
  ],
};

export function mountWork(root) {
  if (!root) return;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const terminals = [];

  for (const host of root.querySelectorAll("[data-terminal]")) {
    const lines = PANELS[host.dataset.terminal]?.() ?? [];
    const text = lines.map(([kind, value]) => (kind === "cmd" ? `$ ${value}` : value)).join("\n");
    // Screen readers get the whole readout at once; the typed copy is decoration.
    const spoken = document.createElement("pre");
    spoken.className = "visually-hidden";
    spoken.textContent = text;
    const typed = document.createElement("pre");
    typed.className = "term-screen";
    typed.setAttribute("aria-hidden", "true");
    const rows = lines.map(([kind, value]) => {
      const row = document.createElement("span");
      row.className = `term-line term-${kind}`;
      typed.append(row, "\n");
      return { row, full: kind === "cmd" ? `$ ${value}` : value };
    });
    const cursor = document.createElement("span");
    cursor.className = "term-cursor";
    host.replaceChildren(spoken, typed);
    terminals.push({ host, rows, cursor, total: rows.reduce((sum, item) => sum + item.full.length, 0), shown: -1 });
  }

  function draw() {
    frame = 0;
    const viewport = window.innerHeight;
    for (const terminal of terminals) {
      const top = terminal.host.getBoundingClientRect().top;
      const t = reduced.matches ? 1 : Math.min(1, Math.max(0, (viewport * 0.92 - top) / (viewport * 0.5)));
      const count = Math.round(t * terminal.total);
      if (count === terminal.shown) continue;
      terminal.shown = count;
      let left = count;
      let last = terminal.rows[0].row;
      for (const { row, full } of terminal.rows) {
        const take = Math.max(0, Math.min(full.length, left));
        row.textContent = full.slice(0, take);
        if (take > 0) last = row;
        left -= full.length;
      }
      last.append(terminal.cursor);
      terminal.host.classList.toggle("is-typing", count > 0 && count < terminal.total);
    }
  }

  let frame = 0;
  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(draw);
  };
  document.addEventListener("scroll", schedule, { passive: true, capture: true });
  window.addEventListener("resize", schedule, { passive: true });
  reduced.addEventListener("change", schedule);
  draw();
  mountScrollData(root);
}
