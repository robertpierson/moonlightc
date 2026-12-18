/** "0.6.81" > "0.6.80"? Plain numeric compare, missing parts count as 0. */
export function newer(a, b) {
  const x = String(a).replace(/^v/, "").split(".").map(Number);
  const y = String(b).replace(/^v/, "").split(".").map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] || 0) - (y[i] || 0);
    if (d) return d > 0;
  }
  return false;
}
