/* Checks the optimizer against brute force: npm test */
const assert = require('assert');
const { solve, runAgent } = require('./public/engine.js');
let seed = 7; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
for (let t = 0; t < 500; t++) {
  const items = Array.from({ length: 1 + Math.floor(rnd() * 12) }, (_, id) => ({ id, cost: 1 + Math.floor(rnd() * 40), score: rnd() * 100 }));
  const budget = Math.floor(rnd() * 150);
  let best = 0;
  for (let m = 0; m < 1 << items.length; m++) {
    let c = 0, v = 0; items.forEach((p, i) => { if (m >> i & 1) { c += p.cost; v += p.score; } });
    if (c <= budget && v > best) best = v;
  }
  const got = solve(items, budget, undefined, 1e6);
  assert(Math.abs(got.value - best) < 1e-6 && got.cost <= budget);
}
const out = runAgent({ budget: 30, projects: [{ type: 'LED Lighting', cost: 30 }, { type: 'EV Shuttle', cost: 30 }] });
assert(out.ok && out.totals.used === 30 && out.rows[0].name === 'LED Lighting' && out.rows[0].savings === 12);
assert(!runAgent({ budget: -1, projects: [] }).ok);
assert(!runAgent({ budget: 10, projects: [{ type: 'toString', cost: 5 }] }).ok);
console.log('All tests passed');
