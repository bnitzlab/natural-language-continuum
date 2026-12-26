"use strict";

const field = document.querySelector("#field");
const browse = document.querySelector("#dimension");
const index = document.querySelector("#index");
const level = document.querySelector("#level");
const minus = document.querySelector("#minus");
const plus = document.querySelector("#plus");
const confirmButton = document.querySelector("#confirm");
const explanation = document.querySelector("#explanation");
const promptText = explanation.textContent;
const dimensions = Number(browse.max);
const maxLevel = 31;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

let selected = Math.floor(Math.random() * dimensions);
let center = selected;
let half, pitch, handle, drag;

// Illustrative heights for the mock, with the same 32 positions as the grid.
const initial = Array.from({ length: dimensions }, (_, i) => {
  const t = i - selected;
  const wave = .49 + .24 * Math.cos(.214 * t + .38) + .105 * Math.cos(.411 * t + 1.12)
    + .062 * Math.sin(.691 * t - .52) + .17 * (Math.random() - .5);
  return clamp(Math.round(wave * maxLevel), 0, maxLevel);
});
const vector = initial.slice();

function drawRow(row, i, value = vector[i]) {
  row.value = value;
  row.style.setProperty("--fill", 100 * value / maxLevel + "%");
  row.style.setProperty("--start", 100 * initial[i] / maxLevel + "%");
  row.classList.toggle("changed", initial[i] !== Math.round(value));
  row.setAttribute("aria-valuetext", Math.round(value) + " of " + maxLevel);
}

function controls() {
  browse.value = selected + 1;
  index.textContent = selected + 1;
  level.value = vector[selected];
  minus.disabled = vector[selected] === 0;
  plus.disabled = vector[selected] === maxLevel;
}

function draw() {
  center = clamp(center, half, dimensions - 1 - half);
  field.parentElement.style.setProperty("--row-offset", (selected - center) * pitch + "px");
  for (let k = 0; k < field.children.length; k++) {
    const i = center - half + k;
    const row = field.children[k];
    row.setAttribute("aria-label", "Dimension " + (i + 1));
    row.tabIndex = i === selected ? 0 : -1;
    row.classList.toggle("active", i === selected);
    drawRow(row, i);
  }
  controls();
}

// Keep only the visible bank of sliders in the DOM.
function layout() {
  const style = getComputedStyle(field);
  pitch = parseFloat(style.getPropertyValue("--pitch"));
  handle = parseFloat(style.getPropertyValue("--width"));
  half = Math.floor((field.clientHeight / pitch - 1) / 2);
  const rows = document.createDocumentFragment();
  for (let k = 0; k < 2 * half + 1; k++) {
    const row = document.createElement("input");
    row.type = "range";
    row.min = 0;
    row.max = maxLevel;
    row.step = "any"; // Follow the pointer smoothly and snap on release.
    rows.append(row);
  }
  field.replaceChildren(rows);
  center = selected;
  draw();
}

function select(i) {
  selected = clamp(i, 0, dimensions - 1);
  center = selected;
  draw();
  if (field.contains(document.activeElement)) {
    field.children[selected - center + half].focus({ preventScroll: true });
  }
}

function edit(value) {
  const next = clamp(Math.round(value), 0, maxLevel);
  if (vector[selected] !== next) {
    vector[selected] = next;
    explanation.textContent = promptText;
  }
  drawRow(field.children[selected - center + half], selected);
  controls();
}

browse.addEventListener("input", () => select(Number(browse.value) - 1));
minus.addEventListener("click", () => edit(vector[selected] - 1));
plus.addEventListener("click", () => edit(vector[selected] + 1));

field.addEventListener("wheel", event => {
  if (event.ctrlKey || !event.deltaY || drag) return;
  event.preventDefault();
  const pixels = event.deltaMode === 0 ? event.deltaY : event.deltaY * pitch;
  select(selected + Math.sign(pixels) * Math.max(1, Math.round(Math.abs(pixels) / pitch)));
}, { passive: false });

field.addEventListener("pointerdown", event => {
  if (!event.isPrimary || event.button !== 0 || drag) return;
  event.preventDefault();
  const rect = field.getBoundingClientRect();
  const offset = Math.round((event.clientY - rect.top - rect.height / 2) / pitch);
  const i = center + clamp(offset, -half, half);
  const left = rect.left + handle / 2;
  const width = rect.width - handle;
  const thumb = left + width * vector[i] / maxLevel;
  const grab = Math.abs(event.clientX - thumb) < (event.pointerType === "touch" ? 18 : 7);
  drag = {
    id: event.pointerId, x: event.clientX, y: event.clientY, center, selected,
    left: grab ? left + event.clientX - thumb : left, width, axis: null
  };
  field.setPointerCapture(event.pointerId);
  selected = i;
  draw();
});

function move(event) {
  if (!drag || event.pointerId !== drag.id) return;
  const dx = event.clientX - drag.x;
  const dy = event.clientY - drag.y;
  if (!drag.axis && Math.max(Math.abs(dx), Math.abs(dy)) > 4) {
    drag.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
    field.classList.toggle("scrolling", drag.axis === "y");
  }
  if (drag.axis === "y") {
    select(drag.center - Math.round(dy / pitch));
  } else if (drag.axis === "x") {
    const value = clamp((event.clientX - drag.left) / drag.width, 0, 1) * maxLevel;
    drawRow(field.children[selected - center + half], selected, value);
    level.value = Math.round(value);
  }
}

field.addEventListener("pointermove", move);
field.addEventListener("pointerup", event => {
  if (!drag || event.pointerId !== drag.id) return;
  move(event);
  if (drag.axis !== "y") edit((event.clientX - drag.left) / drag.width * maxLevel);
  drag = null;
  field.classList.remove("scrolling");
});

function cancelDrag() {
  if (!drag) return;
  selected = drag.selected;
  center = drag.center;
  drag = null;
  field.classList.remove("scrolling");
  draw();
}
field.addEventListener("lostpointercapture", cancelDrag);
field.addEventListener("pointercancel", cancelDrag);

// Also handle changes made by assistive technology and native range controls.
field.addEventListener("input", event => {
  if (drag) return;
  selected = center - half + Array.prototype.indexOf.call(field.children, event.target);
  const value = event.target.valueAsNumber;
  draw();
  edit(value);
});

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
  if (drag) return;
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
  explanation.textContent = text;
}

confirmButton.addEventListener("click", confirmVector);
document.addEventListener("keydown", event => {
  if (event.altKey || event.ctrlKey || event.metaKey || drag) return;
  switch (event.key.toLowerCase()) {
    case "v": if (!event.repeat) confirmVector(); break;
    case "+": case "=": edit(vector[selected] + 1); break;
    case "-": edit(vector[selected] - 1); break;
    case "arrowup": select(selected - 1); break;
    case "arrowdown": select(selected + 1); break;
    case "arrowleft": edit(vector[selected] - 1); break;
    case "arrowright": edit(vector[selected] + 1); break;
    default: return;
  }
  event.preventDefault();
});

layout();
new ResizeObserver(() => {
  cancelDrag();
  layout();
}).observe(field);
