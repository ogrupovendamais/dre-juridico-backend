import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const healthUtils = require('../../web/modules/health-utils.js');

// 1. getDefaultHealthData
const def = healthUtils.getDefaultHealthData('2026-10');
assert.equal(def.month, '2026-10');
assert.equal(def.leads, 45);
assert.equal(def.contracts, 5);
assert.equal(def.sources.ads, 18);

const defAuto = healthUtils.getDefaultHealthData();
assert.match(defAuto.month, /^\d{4}-\d{2}$/);

// 2. calcCommercialInsights — saudável (padrão)
const healthy = healthUtils.calcCommercialInsights(def);
assert.equal(healthy.healthClass, 'healthy');
assert.equal(healthy.monthLabel, 'Outubro de 2026');
assert.equal(healthy.champion.key, 'ads');
assert.equal(healthy.champPct, '40');
assert.equal(healthy.weakest.id, 'cont'); // 5/12 = 41.67% -> drop 58.33%
assert.match(healthy.factText, /Outubro de 2026/);
assert.match(healthy.bottleneckText, /Fechamento da Proposta/);

// 3. calcCommercialInsights — crítico (SLA > 35 e conversão < 6%)
const critical = healthUtils.calcCommercialInsights({
  month: '2026-11',
  leads: 100,
  qualified: 40,
  unqualified: 60,
  scheduled: 30,
  conducted: 25,
  proposals: 20,
  contracts: 4,
  sla: 45,
  loss_reason: 'Demora no retorno',
  follow_up: 12,
  sources: { ads: 10, organic: 20, referral: 60, other: 10 }
});
assert.equal(critical.healthClass, 'critical');
assert.equal(critical.champion.key, 'referral');
assert.equal(critical.weakest.id, 'cont'); // 4/20 = 20% -> drop 80%

// 4. calcCommercialInsights — atenção (SLA 22, conversão 12%) e gargalo no comparecimento (cond)
const warning = healthUtils.calcCommercialInsights({
  month: '2026-12',
  leads: 50,
  qualified: 45,
  unqualified: 5,
  scheduled: 40,
  conducted: 10,
  proposals: 9,
  contracts: 8,
  sla: 22,
  sources: { ads: 25, organic: 10, referral: 10, other: 5 }
});
assert.equal(warning.healthClass, 'warning');
assert.equal(warning.weakest.id, 'cond');
assert.match(warning.bottleneckText, /Comparecimento \/ No-Show/);

console.log('OK: health-utils unit tests passed (4 suites)');
