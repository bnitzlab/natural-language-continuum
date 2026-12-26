"use strict";

const field = document.querySelector("#field");
const browse = document.querySelector("#dimension");
const editMarks = document.querySelector("#edit-marks");
const browseIndex = document.querySelector("#browse-index");
const finder = document.querySelector("#finder");
const finderButton = finder.querySelector("button");
const query = document.querySelector("#query");
const finderError = document.querySelector("#finder-error");
const actions = document.querySelector("#actions");
const minus = document.querySelector("#minus");
const plus = document.querySelector("#plus");
const confirmButton = document.querySelector("#confirm");
const discardButton = document.querySelector("#discard");
const explanation = document.querySelector("#explanation");
const dimensions = Number(browse.max);
const maxLevel = 31;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

let selected = 0;
let half, pitch, drag, hideIndex;

// Randomize the starting contour without changing the selected dimension.
function randomVector() {
  const waveOffset = Math.floor(Math.random() * dimensions);
  return Array.from({ length: dimensions }, (_, i) => {
    const t = i - waveOffset;
    const wave = .49 + .24 * Math.cos(.214 * t + .38) + .105 * Math.cos(.411 * t + 1.12)
      + .062 * Math.sin(.691 * t - .52) + .17 * (Math.random() - .5);
    return clamp(Math.round(wave * maxLevel), 0, maxLevel);
  });
}

let confirmed = randomVector();
let vector = confirmed.slice();

const api = "https://bnitz-continuum.enricobottazzi.workers.dev";
const file = document.querySelector("#file");
const fileError = document.querySelector("#file-error");
const cache = new Map();
let controller;
let confirmedText = "";

function replaceVector(next) {
  controller?.abort();
  controller = null;
  confirmed = next;
  vector = next.slice();
  confirmedText = "";
  fileError.textContent = "";
  updateActions();
  draw();
}

document.querySelector("#random").addEventListener("click", () => replaceVector(randomVector()));

document.querySelector("#export").addEventListener("click", () => {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([JSON.stringify(vector)], { type: "application/json" }));
  link.download = "continuum.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
});

document.querySelector("#import").addEventListener("click", () => file.click());
file.addEventListener("change", async () => {
  const input = file.files[0];
  if (!input) return;
  file.value = "";
  try {
    if (input.size > 65536) throw new Error();
    const next = JSON.parse(await input.text());
    if (!Array.isArray(next) || next.length !== dimensions ||
        !next.every(n => Number.isInteger(n) && n >= 0 && n <= maxLevel)) throw new Error();
    replaceVector(next);
    // A file can retrieve a saved point, but never start a paid job on its own.
    explain(false);
  } catch {
    fileError.textContent = "Choose a JSON array of 3,584 levels from 0 to 31.";
  }
});

function drawRow(row, i) {
  row.hidden = i < 0 || i >= dimensions;
  if (row.hidden) return;
  row.setAttribute("aria-label", "Dimension " + (i + 1));
  row.setAttribute("aria-valuenow", vector[i]);
  row.style.setProperty("--position", vector[i] / maxLevel);
  row.style.setProperty("--start", 100 * confirmed[i] / maxLevel + "%");
  row.classList.toggle("changed", confirmed[i] !== vector[i]);
}

function controls() {
  browse.value = selected + 1;
  browse.setAttribute("aria-valuetext", "Dimension " + (selected + 1) + ", level " + vector[selected]);
  minus.disabled = vector[selected] === 0;
  plus.disabled = vector[selected] === maxLevel;
}

function draw() {
  for (let k = 0; k < field.children.length; k++) {
    drawRow(field.children[k], selected - half + k);
  }
  controls();
}

// An odd number of rows keeps the selected dimension in the middle.
function layout() {
  pitch = parseFloat(getComputedStyle(field).getPropertyValue("--pitch"));
  half = Math.floor((field.clientHeight / pitch - 1) / 2);
  const rows = document.createDocumentFragment();
  for (let k = 0; k < 2 * half + 1; k++) {
    const row = document.createElement("span");
    row.setAttribute("role", "meter");
    row.setAttribute("aria-valuemin", 0);
    row.setAttribute("aria-valuemax", maxLevel);
    if (k === half) row.classList.add("active");
    rows.append(row);
  }
  field.replaceChildren(rows);
  draw();
}

function select(i) {
  const next = clamp(i, 0, dimensions - 1);
  if (next === selected) return;
  selected = next;
  draw();
  showIndex();
}

function showIndex() {
  browseIndex.textContent = selected + 1;
  browseIndex.style.setProperty("--position", selected / (dimensions - 1));
  browseIndex.hidden = false;
  clearTimeout(hideIndex);
  hideIndex = setTimeout(() => { browseIndex.hidden = true; }, 1200);
}

function updateActions(message = "") {
  controller?.abort();
  controller = null;
  editMarks.replaceChildren();
  vector.forEach((value, i) => {
    if (value === confirmed[i]) return;
    const mark = document.createElement("span");
    mark.style.top = 100 * i / (dimensions - 1) + "%";
    editMarks.append(mark);
  });
  const pending = editMarks.childElementCount > 0;
  actions.hidden = !pending && !!confirmedText;
  confirmButton.hidden = false;
  discardButton.hidden = !pending;
  explanation.textContent = message || (pending ? "" : confirmedText);
  explanation.parentElement.scrollTop = 0;
}

function step(delta) {
  fileError.textContent = "";
  vector[selected] += delta;
  updateActions();
  drawRow(field.children[half], selected);
  controls();
}

browse.addEventListener("input", () => select(Number(browse.value) - 1));
browse.addEventListener("click", showIndex);

function closeFinder() {
  query.hidden = true;
  query.value = "";
  finderError.hidden = true;
  finderButton.setAttribute("aria-expanded", "false");
}

finder.addEventListener("submit", event => {
  event.preventDefault();
  if (query.hidden) {
    query.hidden = false;
    finderButton.setAttribute("aria-expanded", "true");
    query.focus();
    return;
  }
  const text = query.value.trim();
  if (!text) return closeFinder();
  const number = Number(text);
  if (!/^\d+$/.test(text) || number < 1 || number > dimensions) {
    finderError.hidden = false;
    query.focus();
    query.select();
    return;
  }
  if (number === selected + 1) showIndex();
  else select(number - 1);
  closeFinder();
  browse.focus({ preventScroll: true });
});
query.addEventListener("input", () => { finderError.hidden = true; });
finder.addEventListener("keydown", event => {
  if (event.key === "Escape") {
    closeFinder();
    finderButton.focus();
  }
});
finder.addEventListener("focusout", event => {
  if (event.relatedTarget && !finder.contains(event.relatedTarget)) closeFinder();
});
document.addEventListener("pointerdown", event => {
  if (!query.hidden && !finder.contains(event.target)) closeFinder();
});

minus.addEventListener("click", () => step(-1));
plus.addEventListener("click", () => step(1));

field.addEventListener("wheel", event => {
  if (event.ctrlKey || !event.deltaY || drag) return;
  event.preventDefault();
  const pixels = event.deltaMode === 0 ? event.deltaY : event.deltaY * pitch;
  select(selected + Math.sign(pixels) * Math.max(1, Math.round(Math.abs(pixels) / pitch)));
}, { passive: false });

field.addEventListener("pointerdown", event => {
  if (!event.isPrimary || event.button !== 0 || drag) return;
  event.preventDefault();
  drag = { id: event.pointerId, x: event.clientX, y: event.clientY, selected, axis: null };
  field.setPointerCapture(event.pointerId);
});

function move(event) {
  if (!drag || event.pointerId !== drag.id) return;
  const dx = event.clientX - drag.x;
  const dy = event.clientY - drag.y;
  if (!drag.axis && Math.max(Math.abs(dx), Math.abs(dy)) > 4) {
    drag.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
    field.classList.toggle("scrolling", drag.axis === "y");
  }
  if (drag.axis === "y") select(drag.selected - Math.round(dy / pitch));
}

field.addEventListener("pointermove", move);
field.addEventListener("pointerup", event => {
  if (!drag || event.pointerId !== drag.id) return;
  move(event);
  drag = null;
  field.classList.remove("scrolling");
});

function cancelDrag() {
  if (!drag) return;
  select(drag.selected);
  drag = null;
  field.classList.remove("scrolling");
}
field.addEventListener("lostpointercapture", cancelDrag);
field.addEventListener("pointercancel", cancelDrag);

async function explain(create) {
  if (drag || actions.hidden || controller) return;
  const key = vector.map(v => v.toString(32)).join("");
  controller = new AbortController();
  const { signal } = controller;
  let text = cache.get(key);
  let path = create ? "/explain" : "/status";
  const started = Date.now();
  let message = "Couldn’t load an explanation. Try again.";
  try {
    confirmButton.hidden = true;
    explanation.textContent = create ? "Generating…" : "Checking…";
    while (!text) {
      signal.throwIfAborted();
      const response = await fetch(api + path, {
        method: "POST", body: key, signal: AbortSignal.any([signal, AbortSignal.timeout(25000)]),
      });
      if (response.status === 404 && !create) {
        if (!signal.aborted) updateActions();
        return;
      }
      if (response.status === 429) message = "Try again in a minute.";
      if (response.status === 503) message = "The verbalizer is offline.";
      if (!response.ok) throw new Error();
      if (response.status === 202) {
        path = "/status";
        explanation.textContent = Date.now() - started > 10000
          ? "Generating… A cold start can take a couple of minutes." : "Generating…";
        await new Promise(resolve => setTimeout(resolve, 1500));
        continue;
      }
      text = (await response.json()).explanation;
      if (typeof text !== "string" || !text.trim()) throw new Error();
      cache.set(key, text);
    }
    if (signal.aborted) return;
    confirmed = vector.slice();
    confirmedText = text;
    updateActions();
    draw();
  } catch {
    if (!signal.aborted) updateActions(message);
  }
}

function confirmVector() {
  explain(true);
}

function discardChanges() {
  if (drag || actions.hidden || discardButton.hidden) return;
  vector = confirmed.slice();
  updateActions();
  draw();
}

confirmButton.addEventListener("click", confirmVector);
discardButton.addEventListener("click", discardChanges);
document.addEventListener("keydown", event => {
  if (event.target === query) return;
  if (event.altKey || event.ctrlKey || event.metaKey || drag) return;
  switch (event.key.toLowerCase()) {
    case "v": if (!event.repeat) confirmVector(); break;
    case "x": if (!event.repeat) discardChanges(); break;
    case "+": plus.click(); break;
    case "-": minus.click(); break;
    case "arrowup": select(selected - 1); break;
    case "arrowdown": select(selected + 1); break;
    default: return;
  }
  event.preventDefault();
});

layout();
updateActions();
window.addEventListener("pageshow", event => {
  if (event.persisted) select(0);
});
new ResizeObserver(() => {
  cancelDrag();
  layout();
}).observe(field);
