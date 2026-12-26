"use strict";

const left = document.querySelector("#left");
const right = document.querySelector("#right");
const choices = document.querySelector("#choices");
const mix = document.querySelector("#mix");
const explanation = document.querySelector("#explanation");
const retry = document.querySelector("#retry");
const field = document.querySelector("#field");
const browse = document.querySelector("#dimension");
const dimensions = Number(browse.max);
const clamp = (n, low, high) => Math.max(low, Math.min(n, high));
let concepts, vectors, bounds, pair;
let pitch, half, drag;
let selected = Number(browse.value) - 1;

async function read(path) {
  const response = await fetch(path, { signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error(path);
  return path.endsWith(".bin") ? new Float32Array(await response.arrayBuffer()) : response.json();
}

function show(text, failed = false) {
  retry.hidden = !failed;
  if (text === explanation.textContent) return;
  explanation.textContent = text;
  explanation.parentElement.scrollTop = 0;
}

async function initialize() {
  show("Loading…");
  try {
    [concepts, vectors, bounds] = await Promise.all([
      read("concepts.json"), read("vectors.bin"), read("bounds.bin"),
    ]);
    if (concepts.length !== 100 || vectors.length !== dimensions * 100 || bounds.length !== dimensions * 2) {
      throw new Error("Incomplete data");
    }
  } catch {
    show("Couldn’t load the concepts.", true);
    return;
  }

  choices.replaceChildren(...concepts.map(({ label }, index) => {
    const option = document.createElement("div");
    option.setAttribute("role", "option");
    option.tabIndex = -1;
    option.dataset.index = index;
    option.textContent = label;
    return option;
  }).sort((a, b) => a.textContent.localeCompare(b.textContent, "en")));

  setEndpoint(left, 7);
  setEndpoint(right, 11);
  for (const control of [left, right, mix, browse]) control.disabled = false;
  mix.value = 0;
  layout();
  new ResizeObserver(layout).observe(field);
  loadPair();
}

function setEndpoint(button, index) {
  button.value = index;
  button.textContent = concepts[index].label;
  button.setAttribute("aria-label", (button === left ? "Left" : "Right") + " concept, " + button.textContent);
}

// One static file per lower endpoint. Reversing the pair reuses the same
// explanations and float32 operations in the original generation order.
async function loadPair() {
  const a = Number(left.value), b = Number(right.value);
  const current = { low: Math.min(a, b), high: Math.max(a, b), reversed: a > b };
  pair = current;
  render();
  try {
    const group = await read("pairs/" + current.low + ".json");
    current.sentences = group[current.high];
    if (current.sentences?.length !== 99) throw new Error("Incomplete pair");
  } catch {
    current.failed = true;
  }
  if (current === pair) render();
}

function render() {
  const step = Number(mix.value);
  const amount = pair.reversed ? 100 - step : step;
  mix.setAttribute("aria-valuetext", (100 - step) + "% " + left.textContent + ", " + step + "% " + right.textContent);
  if (amount === 0) show(concepts[pair.low].sentence);
  else if (amount === 100) show(concepts[pair.high].sentence);
  else if (pair.failed) show("Couldn’t load this blend.", true);
  else show(pair.sentences?.[amount - 1] ?? "Loading…");

  const alpha = amount / 100;
  pair.lowWeight = Math.fround(1 - alpha);
  pair.highWeight = Math.fround(alpha);
  draw();
}

retry.addEventListener("click", () => pair ? loadPair() : initialize());
mix.addEventListener("input", render);

let trigger, typed = "", lastKeyTime = 0;

function closeChoices(restoreFocus = false) {
  if (!trigger) return;
  choices.hidden = true;
  trigger.setAttribute("aria-expanded", "false");
  if (restoreFocus) trigger.focus({ preventScroll: true });
  trigger = null;
}

function openChoices(button) {
  if (trigger === button) return closeChoices();
  closeChoices();
  trigger = button;
  typed = "";
  trigger.setAttribute("aria-expanded", "true");
  choices.setAttribute("aria-label", button === left ? "Left concept" : "Right concept");
  const other = button === left ? right : left;
  let current;
  for (const option of choices.children) {
    const index = option.dataset.index;
    option.setAttribute("aria-selected", index === trigger.value);
    option.setAttribute("aria-disabled", index === other.value);
    if (index === trigger.value) current = option;
  }
  choices.hidden = false;
  choices.scrollTop = current.offsetTop - (choices.clientHeight - current.offsetHeight) / 2;
  current.focus({ preventScroll: true });
}

function choose(option) {
  if (!option || option.getAttribute("aria-disabled") === "true") return;
  setEndpoint(trigger, option.dataset.index);
  mix.value = trigger === left ? 0 : 100;
  closeChoices(true);
  loadPair();
}

for (const button of [left, right]) {
  button.addEventListener("click", () => openChoices(button));
}
document.addEventListener("pointerdown", event => {
  if (trigger && !choices.contains(event.target) && event.target !== trigger) closeChoices();
});
choices.addEventListener("click", event => choose(event.target.closest('[role="option"]')));
choices.addEventListener("keydown", event => {
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  const items = [...choices.querySelectorAll('[aria-disabled="false"]')];
  const index = items.indexOf(event.target);
  let next;
  switch (event.key) {
    case "ArrowDown": next = items[Math.min(items.length - 1, index + 1)]; break;
    case "ArrowUp": next = items[Math.max(0, index - 1)]; break;
    case "Home": next = items[0]; break;
    case "End": next = items.at(-1); break;
    case "Enter": case " ": choose(items[index]); break;
    case "Escape": closeChoices(true); break;
    case "Tab": closeChoices(true); return;
    default:
      if (event.key.length !== 1) return;
      if (event.timeStamp - lastKeyTime > 750) typed = "";
      typed += event.key.toLowerCase();
      lastKeyTime = event.timeStamp;
      next = items.find(item => item.textContent.toLowerCase().startsWith(typed));
  }
  event.preventDefault();
  next?.focus({ preventScroll: true });
  next?.scrollIntoView({ block: "nearest" });
});

function draw() {
  if (!pair) return;
  const first = clamp(selected - half, 0, dimensions - field.childElementCount);
  for (let k = 0; k < field.childElementCount; k++) {
    const d = first + k;
    const a = Math.fround(pair.lowWeight * vectors[pair.low * dimensions + d]);
    const b = Math.fround(pair.highWeight * vectors[pair.high * dimensions + d]);
    const value = Math.fround(a + b);
    const position = (value - bounds[d]) / (bounds[dimensions + d] - bounds[d]);
    field.children[k].style.setProperty("--position", clamp(position, 0, 1));
  }
  browse.value = selected + 1;
  browse.setAttribute("aria-valuetext", "Dimension " + (selected + 1) + " of " + dimensions);
  field.setAttribute("aria-label", "Interpolated vector, dimensions " + (first + 1) + " to " + (first + field.childElementCount));
}

function layout() {
  pitch = parseFloat(getComputedStyle(field).getPropertyValue("--pitch"));
  half = Math.floor((field.clientHeight / pitch - 1) / 2);
  const rows = document.createDocumentFragment();
  for (let k = 0; k < 2 * half + 1; k++) rows.append(document.createElement("span"));
  field.replaceChildren(rows);
  draw();
}

function select(index) {
  selected = clamp(index, 0, dimensions - 1);
  draw();
}
browse.addEventListener("input", () => select(Number(browse.value) - 1));

field.addEventListener("wheel", event => {
  if (event.ctrlKey || !event.deltaY || drag) return;
  event.preventDefault();
  const pixels = event.deltaMode ? event.deltaY * pitch : event.deltaY;
  select(selected + Math.sign(pixels) * Math.max(1, Math.round(Math.abs(pixels) / pitch)));
}, { passive: false });

field.addEventListener("pointerdown", event => {
  if (!event.isPrimary || event.button !== 0 || drag) return;
  drag = { id: event.pointerId, y: event.clientY, selected };
  field.setPointerCapture(event.pointerId);
});
field.addEventListener("pointermove", event => {
  if (event.pointerId !== drag?.id) return;
  const delta = Math.round((drag.y - event.clientY) / pitch);
  field.classList.toggle("scrolling", !!delta);
  select(drag.selected + delta);
});
field.addEventListener("lostpointercapture", () => {
  drag = null;
  field.classList.remove("scrolling");
});
document.addEventListener("keydown", event => {
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || drag || trigger || !pair) return;
  if ((event.target === left || event.target === right) && ["ArrowUp", "ArrowDown"].includes(event.key)) {
    openChoices(event.target);
  } else {
    switch (event.key) {
      case "ArrowUp": select(selected - 1); break;
      case "ArrowDown": select(selected + 1); break;
      case "ArrowLeft": mix.stepDown(); render(); break;
      case "ArrowRight": mix.stepUp(); render(); break;
      default: return;
    }
  }
  event.preventDefault();
});

initialize();
