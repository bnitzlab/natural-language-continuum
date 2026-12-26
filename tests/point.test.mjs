import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import { activations, valid } from "../api/point.mjs";

const bytes = readFileSync(new URL("../interface/bounds.bin", import.meta.url));
const bounds = new Float32Array(bytes.buffer, bytes.byteOffset, bytes.length / 4);

test("the published percentile file stays fixed across deployments", () => {
  assert.equal(bytes.length, 28672);
  assert.equal(createHash("sha256").update(bytes).digest("hex"),
    "9aebf6a6963a9f382bde55a98d58ef6b4da08efa11773be91549bf2a64918afa");
});

test("all positions are required, including the final dimension", () => {
  const key = "0".repeat(3583);
  assert.ok(valid(key + "v"));
  for (const suffix of ["", "00", "w", "-", " ", "\n", "A"]) assert.ok(!valid(key + suffix));
});

test("all 32 levels span each dimension’s own p01 and p99", () => {
  let previous = Array(3584).fill(-Infinity);
  for (let i = 0; i < 32; i++) {
    const values = activations(i.toString(32).repeat(3584), bounds);
    assert.equal(values.length, 3584);
    for (let d = 0; d < values.length; d++) {
      assert.ok(values[d] > previous[d]);
      assert.equal(values[d], Math.fround(((31 - i) * bounds[d] + i * bounds[d + 3584]) / 31));
    }
    previous = values;
  }
});
