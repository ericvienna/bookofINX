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
import { mountWork, mountYard } from "./work.js";

const canvas = document.getElementById("flames");
const stage = document.getElementById("stage");
// A short loader so the reveal is watched from its first frame, not half way through.
const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const loader = document.createElement("div");
loader.className = "loader";
loader.setAttribute("role", "status");
loader.innerHTML = '<p class="loader-mark">INX #1030</p><div class="loader-bar"><span></span></div><p class="loader-note">Waking Ronin</p>';
const loaderFill = loader.querySelector("span");
const loaderOpened = performance.now();
let begun = false;
function begin() {
  if (begun) return;
  begun = true;
  loaderFill.style.transform = "scaleX(1)";
  const wait = still ? 0 : Math.max(0, 900 - (performance.now() - loaderOpened));
  setTimeout(() => {
    loader.classList.add("is-done");
    document.documentElement.classList.add("is-live");
    model?.arm();
    setTimeout(() => loader.remove(), 900);
  }, wait);
}
if (stage && canvas) {
  document.body.append(loader);
  setTimeout(begin, 12000); // never hold the page hostage to a slow model
} else {
  document.documentElement.classList.add("is-live");
}
const model = stage
  ? createModelLayer(stage, {
      url: "./models/ronin.glb",
      yaw: -Math.PI / 2,
      dock: document.getElementById("work-slot"),
      work: document.getElementById("work"),
      onProgress: (fraction) => (loaderFill.style.transform = `scaleX(${Math.min(0.96, fraction)})`),
      onSettled: begin,
    })
  : null;
if (canvas) startFlames(canvas, model);
document.getElementById("stage-replay")?.addEventListener("click", () => {
  window.scrollTo({ top: 0 });
  model?.replay();
});

const yard = mountYard(document.getElementById("yard"));
if (yard) import("./yard3d.js").then(({ mountYard3d }) => mountYard3d(yard)).catch(() => {});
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
