import "@fontsource/im-fell-english/latin-400.css";
import "@fontsource/im-fell-english/latin-400-italic.css";
import "@fontsource/im-fell-dw-pica/latin-400.css";
import "@fontsource/im-fell-dw-pica/latin-400-italic.css";
import "@fontsource/cormorant-garamond/latin-400.css";
import "@fontsource/cormorant-garamond/latin-400-italic.css";
import "@fontsource/cormorant-garamond/latin-600.css";
import "@fontsource/cormorant-garamond/latin-600-italic.css";
import "@fontsource/unifrakturmaguntia/latin-400.css";
import "./style.css";
import { startFlames } from "./flame.js";
import { mountRecord } from "./record.js";
import { mountChecker } from "./checker.js";
import { createModelLayer } from "./model.js";
import { mountWork } from "./work.js";

const canvas = document.getElementById("flames");
const stage = document.getElementById("stage");
const model = stage ? createModelLayer(stage, { url: "./models/ronin.glb", yaw: -Math.PI / 2 }) : null;
if (canvas) startFlames(canvas, model);
document.getElementById("stage-replay")?.addEventListener("click", () => {
  window.scrollTo({ top: 0 });
  model?.replay();
});

mountWork(document.getElementById("work-rows"));
mountRecord(document.getElementById("record-root"));
mountChecker(document.getElementById("checker-root"));

const chrome = document.querySelector(".chrome");
function syncChromeHeight() {
  if (!chrome) return;
  document.documentElement.style.setProperty(
    "--chrome-h",
    `${Math.ceil(chrome.getBoundingClientRect().height)}px`,
  );
}
syncChromeHeight();
window.addEventListener("resize", syncChromeHeight, { passive: true });

const toc = document.getElementById("toc");
const tocToggle = document.getElementById("toc-toggle");
const progressBar = document.getElementById("progress-bar");
const progressLabel = document.getElementById("progress-label");
const chapters = [...document.querySelectorAll("[data-chapter]")];

function setToc(open) {
  if (!toc || !tocToggle) return;
  toc.hidden = !open;
  tocToggle.setAttribute("aria-expanded", String(open));
  document.body.classList.toggle("toc-open", open);
}

tocToggle?.addEventListener("click", () => {
  setToc(toc?.hidden !== false);
});

toc?.addEventListener("click", (event) => {
  if (event.target.closest("a")) setToc(false);
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") setToc(false);
});

function currentChapter() {
  const mark = window.scrollY + 120;
  let active = chapters[0];
  for (const chapter of chapters) {
    if (chapter.getBoundingClientRect().top + window.scrollY <= mark) active = chapter;
  }
  return active;
}

function onScroll() {
  const doc = document.documentElement;
  const max = doc.scrollHeight - window.innerHeight;
  const ratio = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
  if (progressBar) progressBar.style.transform = `scaleX(${ratio})`;
  const chapter = currentChapter();
  if (progressLabel && chapter) {
    progressLabel.textContent = chapter.getAttribute("data-chapter") || "";
  }
  const id = chapter?.id;
  toc?.querySelectorAll("a").forEach((link) => {
    const match = id && link.getAttribute("href") === `#${id}`;
    link.classList.toggle("is-active", Boolean(match));
  });
}

window.addEventListener("scroll", onScroll, { passive: true });
window.addEventListener("resize", onScroll, { passive: true });
onScroll();
