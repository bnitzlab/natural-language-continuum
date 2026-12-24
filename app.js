"use strict";

const samples = [
  ["A shoreline at low tide.", "The word “receding” suggests that the next phrase will describe what the water leaves behind."],
  ["A navigation chart.", "The passage gives the depth of the channel at its narrowest point."],
  ["An old photograph.", "The narrator is trying to identify a building on the waterfront that no longer exists."],
  ["A map of the coast.", "The writer explains how to fold the paper so that the two edges meet."],
  ["A letter from home.", "The writer returns to a detail both people remember about the coast."],
  ["A weather forecast.", "The phrase “by morning” introduces a change in wind direction."],
  ["A river bank.", "The surrounding words suggest a strip of land at the edge of the water."],
  ["A flock of birds.", "The passage describes their return to the same salt marsh each year."]
];

const grid = document.querySelector("#grid");
const selection = document.querySelector("#selection");
const cursor = document.querySelector("#cursor");
const explored = document.querySelector("#explored");
const axes = [document.querySelector("#x"), document.querySelector("#y")];
const dimensions = 3584;
const size = 32;
const pitch = 7;
const random = limit => Math.floor(Math.random() * limit);
const point = Array.from({ length: dimensions }, () => random(size));
let horizontal = random(dimensions);
let vertical = random(dimensions);
while (vertical === horizontal) vertical = random(dimensions);

// Draw each shared edge once so the grid stays sharp at fractional page offsets.
const lines = Array.from({ length: size + 1 }, (_, i) => {
  const position = i * pitch + 0.5;
  return `M0 ${position}H225 M${position} 0V225`;
});
document.querySelector("#lines").setAttribute("d", lines.join(" "));

// One base-32 digit per dimension makes this an exact, axis-independent key.
const pointKey = () => point.map(n => n.toString(32)).join("");
const prefix = "interconcept:mock:v1:";
const saved = new Map();
const visible = new Set();
let lastSample;
let x, y;

// Keep the mock cache local to this browser. File previews may disable storage.
try {
  for (const key of Object.keys(localStorage)) {
    if (!key.startsWith(prefix) || key.length !== prefix.length + dimensions) continue;
    const sample = Number(localStorage.getItem(key));
    if (samples[sample]) saved.set(key.slice(prefix.length), sample);
  }
} catch {
  // In-memory history still works.
}

function explain(key) {
  if (!saved.has(key)) {
    let sample = random(samples.length);
    while (sample === lastSample) sample = random(samples.length);
    saved.set(key, sample);
    try {
      localStorage.setItem(prefix + key, String(sample));
    } catch {
      // Keep exploring if storage is full or unavailable.
    }
  }
  lastSample = saved.get(key);
  const [title, text] = samples[lastSample];
  document.querySelector("#explanation strong").textContent = title;
  document.querySelector("#explanation span").textContent = text;
}

function move(column, row) {
  x = Math.max(0, Math.min(size - 1, column));
  y = Math.max(0, Math.min(size - 1, row));
  cursor.style.display = x === point[horizontal] && y === point[vertical] ? "none" : "";
  cursor.setAttribute("x", pitch * x + 2);
  cursor.setAttribute("y", pitch * (size - 1 - y) + 2);
  cursor.setAttribute("stroke", visible.has(y * size + x) ? "white" : "black");
  grid.setAttribute("aria-label", `Activation grid, column ${x}, row ${y}`);
}

function mark(column, row) {
  visible.add(row * size + column);
}

function draw() {
  const cells = [];
  for (const index of visible) {
    const left = (index % size) * pitch + 1;
    const top = (size - 1 - Math.floor(index / size)) * pitch + 1;
    cells.push(`M${left} ${top}h6v6h-6z`);
  }
  explored.setAttribute("d", cells.join(" "));
  move(point[horizontal], point[vertical]);
  selection.setAttribute("x", x * pitch - 1);
  selection.setAttribute("y", (size - 1 - y) * pitch - 1);
}

function showPlane() {
  const here = pointKey();
  visible.clear();
  // Only a change of plane requires checking the other 3,582 coordinates.
  const samePlane = key => {
    for (let i = 0; i < dimensions; i++) {
      if (i !== horizontal && i !== vertical && key[i] !== here[i]) return false;
    }
    return true;
  };
  for (const key of saved.keys()) {
    if (samePlane(key)) mark(parseInt(key[horizontal], 32), parseInt(key[vertical], 32));
  }
  draw();
}

function confirmPoint() {
  if (point[horizontal] === x && point[vertical] === y) return;
  point[horizontal] = x;
  point[vertical] = y;
  explain(pointKey());
  mark(x, y);
  draw();
}

axes.forEach((select, axis) => {
  const options = document.createDocumentFragment();
  for (let i = 0; i < dimensions; i++) {
    options.append(new Option("x" + (i + 1), String(i)));
  }
  select.append(options);
  select.selectedIndex = axis === 0 ? horizontal : vertical;
  select.options[axis === 0 ? vertical : horizontal].disabled = true;
  select.addEventListener("change", () => {
    const other = axes[1 - axis];
    other.options[axis === 0 ? horizontal : vertical].disabled = false;
    other.options[select.selectedIndex].disabled = true;
    [horizontal, vertical] = axes.map(el => el.selectedIndex);
    showPlane();
  });
});

function locate(event) {
  const rect = grid.getBoundingClientRect();
  if (event.clientX < rect.left || event.clientX >= rect.right ||
      event.clientY < rect.top || event.clientY >= rect.bottom) {
    move(point[horizontal], point[vertical]);
    return;
  }
  const column = Math.floor((event.clientX - rect.left) / pitch);
  const row = Math.floor((event.clientY - rect.top) / pitch);
  move(column, size - 1 - row);
}

grid.addEventListener("pointerdown", event => {
  if (!event.isPrimary || event.button !== 0) return;
  grid.setPointerCapture(event.pointerId);
  locate(event);
});
grid.addEventListener("pointermove", event => {
  if (event.isPrimary) locate(event);
});
grid.addEventListener("pointerleave", () => move(point[horizontal], point[vertical]));
grid.addEventListener("click", event => {
  // Keyboard activation already has a cursor position.
  if (event.detail > 0) locate(event);
  confirmPoint();
});

document.addEventListener("keydown", event => {
  if (event.target !== document.body && event.target !== grid) return;
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  switch (event.key) {
    case "ArrowLeft": move(x - 1, y); break;
    case "ArrowRight": move(x + 1, y); break;
    case "ArrowUp": move(x, y + 1); break;
    case "ArrowDown": move(x, y - 1); break;
    case "Enter": confirmPoint(); break;
    default: return;
  }
  event.preventDefault();
});

explain(pointKey());
showPlane();
