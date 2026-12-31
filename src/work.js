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

// ---- The Yard: the record as a stack of shipping containers ----------------------------------
// Slots are [column, row] from the ground up, with a little drift so it reads as a real stack.
const SLOTS = [
  [-1, 0, 0, 0], [1, 0, 0.2, 0], [-1, 1, 0.9, -0.3], [1, 1, 0.5, 0.2], [-1, 2, -0.4, 0.1], [1, 2, 1.1, -0.4],
];
const PAINT = ["#178f47", "#8a3b24", "#4b3a8f", "#9a8f73", "#34464f", "#8a2f6b"];

function face(kind, children = []) {
  const node = document.createElement("span");
  node.className = `cbox-face cbox-${kind}`;
  node.append(...children);
  return node;
}

function text(tag, className, value) {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = value;
  return node;
}

export function mountYard(root) {
  if (!root) return;
  const scene = root.querySelector("#yard-scene");
  const manifest = root.querySelector("#yard-manifest");
  const stack = document.createElement("div");
  stack.className = "yard-stack";
  const entries = record.entries.slice(0, SLOTS.length);
  const wake = record.character.wake;
  const boxes = [];

  function show(index) {
    const entry = entries[index];
    boxes.forEach((box, i) => box.setAttribute("aria-pressed", String(i === index)));
    const sealed = entry.status === "anchored";
    const lines = [
      ["cmd", `manifest ${entry.id}`],
      ["out", `${pad("cargo", 9)}${entry.title.replace(/ INTERNAL$/, "")}`],
      [sealed ? "ok" : "out", `${pad("seal", 9)}${sealed ? "ANCHORED ON-CHAIN" : "OPEN · draft awaiting the owner"}`],
      ["out", `${pad("logged", 9)}${entry.date}`],
      ["dim", `${pad("sha256", 9)}${entry.sha256}`],
    ];
    if (sealed && entry.id === "001") {
      lines.push(["ok", `${pad("block", 9)}${wake.block.toLocaleString("en-US")}`]);
      lines.push(["dim", `${pad("tx", 9)}${wake.tx}`]);
    }
    lines.push(["dim", entry.internal ? "contents are internal and not published here." : entry.summary]);
    const screen = document.createElement("pre");
    screen.className = "term-screen";
    for (const [kind, value] of lines) {
      screen.append(text("span", `term-line term-${kind}`, kind === "cmd" ? `$ ${value}` : value), "\n");
    }
    manifest.replaceChildren(screen);
  }

  entries.forEach((entry, index) => {
    const [column, row, driftX, driftZ] = SLOTS[index];
    const sealed = entry.status === "anchored";
    const box = document.createElement("div");
    box.className = `cbox ${sealed ? "is-sealed" : "is-open"}`;
    box.tabIndex = 0;
    box.setAttribute("role", "button");
    box.setAttribute("aria-pressed", "false");
    box.setAttribute("aria-label", `Entry ${entry.id}, ${entry.title.replace(/ INTERNAL$/, "")}, ${sealed ? "anchored on-chain" : "draft"}`);
    box.style.setProperty("--cx", String(column * 5.15 + driftX));
    box.style.setProperty("--cy", String((1 - row) * 4.3));
    box.style.setProperty("--cz", String(driftZ));
    box.style.setProperty("--paint", PAINT[index % PAINT.length]);
    box.style.setProperty("--order", String(index));
    box.append(
      face("side", [
        text("span", "cbox-id", `#${entry.id}`),
        text("span", "cbox-title", entry.title.replace(/ INTERNAL$/, "").replace(/^Q\d+ /, "")),
        text("span", "cbox-stamp", sealed ? "SEALED" : "DRAFT"),
      ]),
      face("end", [text("span", "cbox-end-text", sealed ? `BLK ${wake.block}` : "OPEN")]),
      face("top"),
    );
    box.addEventListener("click", () => show(index));
    box.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      show(index);
    });
    boxes.push(box);
    stack.append(box);
  });
  const shadow = document.createElement("span");
  shadow.className = "yard-shadow";
  stack.append(shadow);
  scene.append(stack);
  show(0);

  // The stack leans a little toward the pointer, and a soft light follows it.
  if (window.matchMedia("(pointer: fine)").matches) {
    scene.addEventListener("pointermove", (event) => {
      const box = scene.getBoundingClientRect();
      const x = (event.clientX - box.left) / box.width;
      const y = (event.clientY - box.top) / box.height;
      scene.style.setProperty("--mx", `${(x * 100).toFixed(1)}%`);
      scene.style.setProperty("--my", `${(y * 100).toFixed(1)}%`);
      scene.style.setProperty("--tx", (x - 0.5).toFixed(3));
      scene.style.setProperty("--ty", (y - 0.5).toFixed(3));
    });
    scene.addEventListener("pointerleave", () => {
      scene.style.setProperty("--tx", "0");
      scene.style.setProperty("--ty", "0");
    });
  }
  new IntersectionObserver(
    (seen, observer) => {
      if (!seen.some((item) => item.isIntersecting)) return;
      root.classList.add("is-in");
      observer.disconnect();
    },
    { threshold: 0.25 },
  ).observe(scene);
  return { root, scene, entries, slots: SLOTS, paint: PAINT, show };
}
