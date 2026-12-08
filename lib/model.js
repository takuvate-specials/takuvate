// Football goal model shared by the daily job: fit Poisson goal rates to the
// market's fair chances, then read off scorelines, BTTS and totals.
const fact = [1]; for (let i = 1; i <= 12; i++) fact[i] = fact[i - 1] * i;
const pois = (k, l) => Math.exp(-l) * l ** k / fact[k];
export function grid(lh, la) { const g = []; for (let i = 0; i <= 10; i++) { g[i] = []; for (let j = 0; j <= 10; j++) g[i][j] = pois(i, lh) * pois(j, la); } return g; }
export function stats(g, line) {
  let p1 = 0, pX = 0, p2 = 0, ov = 0, gg = 0, best = [0, 0, 0];
  for (let i = 0; i <= 10; i++) for (let j = 0; j <= 10; j++) {
    const p = g[i][j];
    if (i > j) p1 += p; else if (i === j) pX += p; else p2 += p;
    if (i + j > line) ov += p; if (i && j) gg += p; if (p > best[2]) best = [i, j, p];
  }
  return { p1, pX, p2, ov, gg, best };
}
export function fit(pH, pA, pO, line) {
  let b = [1.4, 1.1, 1e9];
  for (let lh = .2; lh <= 4; lh += .05) for (let la = .2; la <= 4; la += .05) {
    const s = stats(grid(lh, la), line);
    const e = (s.p1 - pH) ** 2 + (s.p2 - pA) ** 2 + (pO == null ? 0 : (s.ov - pO) ** 2);
    if (e < b[2]) b = [lh, la, e];
  }
  return b;
}
