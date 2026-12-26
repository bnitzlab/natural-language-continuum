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

// Illustrative starting levels for the sliders.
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

document.querySelector("#random").addEventListener("click", () => {
  confirmed = randomVector();
  vector = confirmed.slice();
  explanation.textContent = "";
  updateActions();
  draw();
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

function updateActions() {
  editMarks.replaceChildren();
  vector.forEach((value, i) => {
    if (value === confirmed[i]) return;
    const mark = document.createElement("span");
    mark.style.top = 100 * i / (dimensions - 1) + "%";
    editMarks.append(mark);
  });
  const pending = editMarks.childElementCount > 0;
  actions.hidden = !pending;
  explanation.hidden = pending;
}

function step(delta) {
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

const samples = [
  "The passage describes the line left on a harbour wall by the receding tide.",
  "The dark band on the stone shows where the water was a few hours earlier.",
  "The water has fallen far enough to reveal a flight of steps cut into the harbour wall.",
  "A child counts the steps that appear as the tide goes out.",
  "The speaker remembers the exact step from which they used to jump into the sea.",
  "Someone is trying to work out how much time remains before the tide turns.",
  "The same piece of ground appears as land on one map and as water on another.",
  "The writer is looking for a way to draw a coastline that changes twice a day."
];
const cache = new Map();
let previous;

function mockNLA() {
  let sample;
  do {
    sample = samples[Math.floor(Math.random() * samples.length)];
  } while (sample === previous);
  return sample;
}

function confirmVector() {
  if (drag || actions.hidden) return;
  // One base-32 digit per dimension uniquely identifies the complete vector.
  const key = "dimensions:mock:v1:" + vector.map(v => v.toString(32)).join("");
  let text = cache.get(key);
  if (!text) {
    try { text = localStorage.getItem(key); } catch { /* Storage may be disabled. */ }
    if (!text) {
      text = mockNLA();
      try { localStorage.setItem(key, text); } catch { /* Use the in-memory cache. */ }
    }
    cache.set(key, text);
  }
  previous = text;
  confirmed = vector.slice();
  updateActions();
  explanation.textContent = text;
  draw();
}

function discardChanges() {
  if (drag || actions.hidden) return;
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
window.addEventListener("pageshow", event => {
  if (event.persisted) select(0);
});
new ResizeObserver(() => {
  cancelDrag();
  layout();
}).observe(field);
