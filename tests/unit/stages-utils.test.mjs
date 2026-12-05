import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const stages = require('../../web/modules/stages-utils.js');

// 1. formatLegalAreaName
assert.equal(stages.formatLegalAreaName(null), 'Área Geral');
assert.equal(stages.formatLegalAreaName('trabalhista'), 'Direito Trabalhista');
assert.equal(stages.formatLegalAreaName('ambiental'), 'Ambiental');

// 2. buildStageDeviationBadge
assert.match(stages.buildStageDeviationBadge(null), /Sem orçamento/);
assert.match(stages.buildStageDeviationBadge(25.4), /\+25\.4%/);
assert.match(stages.buildStageDeviationBadge(-30.0), /-30\.0%/);
assert.match(stages.buildStageDeviationBadge(10.0), /10\.0%/);

// 3. computeStageProgress
assert.deepEqual(stages.computeStageProgress(0, 5), { pct: 0, barColor: '#10b981' });
assert.deepEqual(stages.computeStageProgress(10, 9), { pct: 90, barColor: '#f59e0b' });
assert.deepEqual(stages.computeStageProgress(10, 12), { pct: 120, barColor: '#ef4444' });

console.log('OK: stages-utils unit tests passed (3 suites)');
