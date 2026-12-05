import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const core = require('../../web/modules/core-utils.js');

// 1. money
assert.match(core.money(1234.5), /1\.234,50/);
assert.match(core.money('invalido'), /0,00/);

// 2. esc (XSS protection + null-safety)
assert.equal(core.esc(null), '');
assert.equal(core.esc('<script>"a"&\'b\'</script>'), '&lt;script&gt;&quot;a&quot;&amp;&#39;b&#39;&lt;/script&gt;');

// 3. localIsoMonth / localIsoDate
const d = new Date(2026, 11, 5); // 2026-12-05
assert.equal(core.localIsoMonth(d), '2026-12');
assert.equal(core.localIsoDate(d), '2026-12-05');

// 4. formatHoursMinutes
assert.equal(core.formatHoursMinutes(null), '0h 00min');
assert.equal(core.formatHoursMinutes(90), '1h 30min');
assert.equal(core.formatHoursMinutes(-15), '-0h 15min');

// 5. computeEntriesTotals
const sample = [
  { data: '2026-12-01', tipo: 'receita', valor: 5000 },
  { data: '2026-12-02', tipo: 'custo', valor: 1000 },
  { data: '2026-12-03', tipo: 'despesa', valor: 500 },
  { data: '2026-11-10', tipo: 'receita', valor: 9999 }
];
const dec = core.computeEntriesTotals(sample, '2026-12');
assert.equal(dec.receita, 5000);
assert.equal(dec.custo, 1000);
assert.equal(dec.despesa, 500);
assert.equal(dec.resultado, 3500);
assert.equal(dec.margem, 70);
assert.equal(dec.count, 3);

const all = core.computeEntriesTotals(sample, '');
assert.equal(all.receita, 14999);
assert.equal(all.count, 4);

console.log('OK: core-utils unit tests passed (5 suites)');
