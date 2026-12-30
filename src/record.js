import record from "./data/record.json";
import { readBatchSeals, REGISTRY, AGENT_ID } from "./chain.js";

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function etherscanLink(href) {
  if (typeof href !== "string" || !href.startsWith("https://etherscan.io/")) return "Etherscan";
  return `<a href="${escapeHtml(href)}" rel="noopener noreferrer">Etherscan</a>`;
}

function statusLabel(status) {
  if (status === "approved") return "Approved";
  if (status === "anchored") return "Anchored on-chain";
  return "Draft";
}

function levelFor(xp) {
  let current = record.levels[0];
  for (const level of record.levels) {
    if (xp >= level.xp) current = level;
  }
  return current;
}

function nextLevel(level) {
  return record.levels.find((item) => item.level === level.level + 1) || null;
}

async function sha256File(file) {
  const buffer = await file.arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", buffer);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function questState(questId) {
  const entry = record.entries.find((item) => item.quest === questId);
  if (!entry) return "open";
  return entry.status;
}

export function mountRecord(root) {
  if (!root) return;

  const earned = record.entries.reduce((sum, entry) => sum + (entry.status === "draft" ? 0 : entry.xp), 0);
  const proposed = record.entries.reduce((sum, entry) => sum + (entry.status === "draft" ? entry.proposedXp : 0), 0);
  const level = levelFor(earned);
  const upcoming = nextLevel(level);
  const cap = Math.max(upcoming ? upcoming.xp : 330, earned + proposed, 1);
  const earnedPct = Math.min(100, (earned / cap) * 100);
  const proposedPct = Math.min(100 - earnedPct, (proposed / cap) * 100);
  const c = record.character;

  root.innerHTML = `
    <p class="kicker">The Record of Ronin</p>
    <h2>On-chain resume</h2>
    <p>Character sheet for the holder-run agent. Draft work is proposed XP only. Earned XP stays at 0 until the owner approves an entry.</p>
    <div class="sheet">
      <div class="sheet-head">
        <div>
          <p class="sheet-name">${escapeHtml(c.name)}</p>
          <p class="sheet-sub">${escapeHtml(c.token)} · ${escapeHtml(c.type)} · Level ${level.level} ${escapeHtml(level.title)}</p>
        </div>
        <div class="seal seal-live" aria-hidden="true">R</div>
      </div>
      <dl class="sheet-grid">
        <div><dt>Traits</dt><dd>${c.traits.map(escapeHtml).join(" · ")}</dd></div>
        <div><dt>ERC-8004 agent</dt><dd>${escapeHtml(c.agentId)}</dd></div>
        <div><dt>INX contract</dt><dd class="contract">${escapeHtml(c.inxContract)}</dd></div>
        <div><dt>ERC-6551 wallet</dt><dd class="contract">${escapeHtml(c.wallet6551)}</dd></div>
        <div><dt>Wake</dt><dd>Block ${escapeHtml(c.wake.block)} · ${escapeHtml(c.wake.when)} · ${etherscanLink(c.wake.etherscan)}</dd></div>
        <div><dt>Wake tx</dt><dd class="contract">${escapeHtml(c.wake.tx)}</dd></div>
      </dl>
      <div class="xp-block">
        <div class="xp-meta">
          <span>Earned ${earned} XP</span>
          <span>Proposed ${proposed} XP</span>
          <span>${upcoming ? `${upcoming.xp} XP to ${escapeHtml(upcoming.title)}` : "Top of the ladder"}</span>
        </div>
        <div class="xp-track" role="img" aria-label="Earned XP ${earned}, proposed XP ${proposed}">
          <span class="xp-earned"></span>
          <span class="xp-proposed"></span>
        </div>
        <p class="cite">Solid green is earned XP. The hatched segment is proposed XP from drafts. The scale includes proposed XP so that segment can be seen.</p>
        <p class="cite">${escapeHtml(record.levelNote)}</p>
        <ol class="level-ladder">
          ${record.levels
            .map(
              (item) =>
                `<li class="${item.level === level.level ? "is-current" : ""}">Level ${item.level} ${escapeHtml(item.title)} · ${item.xp} XP</li>`,
            )
            .join("")}
        </ol>
      </div>
    </div>

    <h3>Quest log</h3>
    <ol class="quest-log">
      ${record.quests
        .map((quest) => {
          const state = questState(quest.id);
          const label = state === "open" ? "Open" : statusLabel(state);
          return `<li><span class="quest-id">${escapeHtml(quest.id)}</span> ${escapeHtml(quest.title)} <span class="chip chip-${state === "open" ? "open" : state}">${label}</span> <span class="cite">${quest.baseXp} base XP</span></li>`;
        })
        .join("")}
    </ol>

    <h3>Skill tree</h3>
    <div class="skill-tree">
      ${record.skills
        .map((tier) => {
          const open = level.level >= tier.tier;
          const skills = tier.names.length
            ? tier.names.map((name) => `<li>${escapeHtml(name)}</li>`).join("")
            : "<li>No named skills on this tier yet.</li>";
          return `<article class="skill-tier ${open ? "is-open" : "is-locked"}"><h4>Tier ${tier.tier} · ${escapeHtml(tier.title)}</h4><ul>${skills}</ul></article>`;
        })
        .join("")}
    </div>

    <h3>Achievement seals</h3>
    <div class="seal-row">
      ${record.achievements
        .map(
          (item) => `
        <article class="wax wax-${escapeHtml(item.state)}">
          <span class="wax-mark">${item.state === "sealed" ? "✦" : item.state === "pending" ? "…" : "·"}</span>
          <h4>${escapeHtml(item.title)}</h4>
          <p>${escapeHtml(item.detail)}</p>
        </article>`,
        )
        .join("")}
    </div>

    <h3>Log</h3>
    <div class="log-list">
      ${record.entries
        .map(
          (entry) => `
        <article class="log-entry">
          <p class="log-title"><span class="quest-id">#${escapeHtml(entry.id)}</span> ${escapeHtml(entry.title)}
            <span class="chip chip-${escapeHtml(entry.status)}">${statusLabel(entry.status)}</span>
            ${entry.internal ? '<span class="chip chip-open">Internal</span>' : ""}
          </p>
          <p>${escapeHtml(entry.summary)}</p>
          <p class="cite">${escapeHtml(entry.date)} · ${entry.status === "draft" ? `Proposed ${entry.proposedXp} XP` : `${entry.xp} XP`}</p>
          <p class="contract">${escapeHtml(entry.sha256)}</p>
          <p class="cite">${escapeHtml(entry.hashNote)}</p>
        </article>`,
        )
        .join("")}
    </div>

    <h3>On-chain seals</h3>
    <div class="rule-card" id="seal-panel">
      <p>Reading ERC-8004 metadata for agent ${AGENT_ID} on registry <span class="contract">${REGISTRY}</span>. Read-only. Looking for keys like <span class="contract">ronin.log.batch.NNN</span>.</p>
      <p id="seal-status">Checking the registry…</p>
    </div>

    <h3>Verify a file</h3>
    <div class="rule-card">
      <p>Drop a file here. The browser hashes it with SubtleCrypto and checks the log. Nothing is uploaded.</p>
      <div id="dropzone" class="dropzone" tabindex="0">Drop a file, or choose one</div>
      <input id="file-pick" type="file" hidden />
      <p id="verify-result" class="cite">No file checked yet.</p>
    </div>
  `;

  const earnedBar = root.querySelector(".xp-earned");
  const proposedBar = root.querySelector(".xp-proposed");
  if (earnedBar) earnedBar.style.width = `${earnedPct}%`;
  if (proposedBar) proposedBar.style.width = `${proposedPct}%`;

  const sealStatus = root.querySelector("#seal-status");
  readBatchSeals()
    .then((seals) => {
      if (!seals.length) {
        sealStatus.textContent = "No seals yet.";
        return;
      }
      sealStatus.replaceChildren();
      seals.forEach((seal, index) => {
        if (index) sealStatus.append(document.createElement("br"));
        const key = document.createElement("span");
        key.className = "contract";
        key.textContent = seal.key;
        sealStatus.append(key, document.createTextNode(` ${seal.value}`));
      });
    })
    .catch(() => {
      sealStatus.textContent = "The registry could not be read from this browser. No seal is claimed.";
    });

  const dropzone = root.querySelector("#dropzone");
  const picker = root.querySelector("#file-pick");
  const result = root.querySelector("#verify-result");

  async function checkFile(file) {
    if (!file) return;
    result.textContent = "Hashing in this browser…";
    try {
      const hash = await sha256File(file);
      const match = record.entries.find((entry) => entry.sha256 === hash);
      if (match) {
        result.textContent = `Match: #${match.id} ${match.title} · ${statusLabel(match.status)} · ${hash}`;
      } else {
        result.textContent = `No match in the log. SHA-256 ${hash}`;
      }
    } catch {
      result.textContent = "This browser could not hash the file.";
    }
  }

  dropzone?.addEventListener("click", () => picker?.click());
  dropzone?.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      picker?.click();
    }
  });
  picker?.addEventListener("change", () => checkFile(picker.files?.[0]));
  dropzone?.addEventListener("dragover", (event) => {
    event.preventDefault();
    dropzone.classList.add("is-over");
  });
  dropzone?.addEventListener("dragleave", () => dropzone.classList.remove("is-over"));
  dropzone?.addEventListener("drop", (event) => {
    event.preventDefault();
    dropzone.classList.remove("is-over");
    checkFile(event.dataTransfer?.files?.[0]);
  });
}
