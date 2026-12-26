const dimensions = 3584;

// One base-32 digit per integer slider position, in dimension order.
export function valid(key) {
  return key.length === dimensions && !/[^0-9a-v]/.test(key);
}

export function activations(key, bounds) {
  if (!valid(key) || bounds.length !== dimensions * 2) throw new Error("Invalid point or bounds");
  return Array.from(key, (digit, d) => {
    const low = bounds[d], high = bounds[d + dimensions];
    return Math.fround(low + parseInt(digit, 32) * (high - low) / 31);
  });
}
