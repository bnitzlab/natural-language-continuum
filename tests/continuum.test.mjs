import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = path => readFileSync(new URL("../interface/" + path, import.meta.url));
const concepts = JSON.parse(read("concepts.json"));

test("100 distinct labels and endpoint sentences in vector order", () => {
  assert.equal(concepts.length, 100);
  assert.equal(new Set(concepts.map(c => c.label)).size, 100);
  assert.ok(concepts.every(c => c.label.trim() && c.sentence.trim()));
  assert.match(concepts[7].sentence, /holomorphic vector fields/);
  assert.match(concepts[11].sentence, /sponge paste/);
});

test("the original full vectors and calibrated percentile bounds are intact", () => {
  for (const [path, count, digest] of [
    ["vectors.bin", 100, "548f0ef4e06d6af1374e993b565be597db2d73f556fecad628bdc23bd2583730"],
    ["bounds.bin", 2, "9aebf6a6963a9f382bde55a98d58ef6b4da08efa11773be91549bf2a64918afa"],
  ]) {
    const bytes = read(path);
    assert.equal(bytes.length, count * 3584 * 4);
    assert.equal(createHash("sha256").update(bytes).digest("hex"), digest);
  }
});

test("every pair has all 99 intermediate explanations", () => {
  for (let low = 0; low < concepts.length - 1; low++) {
    const group = JSON.parse(read("pairs/" + low + ".json"));
    assert.equal(Object.keys(group).length, concepts.length - low - 1);
    for (let high = low + 1; high < concepts.length; high++) {
      assert.equal(group[high].length, 99);
      assert.ok(group[high].every(sentence => sentence.trim()));
    }
  }
});
