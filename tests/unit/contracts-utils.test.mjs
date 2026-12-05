import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const contractsUtils = require('../../web/modules/contracts-utils.js');

// 1. CONTRACT_SUBORIGINS
assert.ok(Array.isArray(contractsUtils.CONTRACT_SUBORIGINS.marketing));
assert.ok(Array.isArray(contractsUtils.CONTRACT_SUBORIGINS.atendimento));
assert.equal(contractsUtils.CONTRACT_SUBORIGINS.marketing.length, 7);
assert.equal(contractsUtils.CONTRACT_SUBORIGINS.atendimento.length, 7);

// 2. getSuboriginLabel
assert.equal(contractsUtils.getSuboriginLabel('marketing', ''), '');
assert.equal(contractsUtils.getSuboriginLabel('marketing', 'google_ads'), 'Google Ads (Pesquisa / Tráfego Pago)');
assert.equal(contractsUtils.getSuboriginLabel('atendimento', 'indicacao_cliente'), 'Indicação de Cliente da Banca');
assert.equal(contractsUtils.getSuboriginLabel('marketing', 'custom_canal'), 'custom_canal');

// 3. formatPtDate
assert.equal(contractsUtils.formatPtDate(''), '—');
assert.equal(contractsUtils.formatPtDate(null), '—');
assert.equal(contractsUtils.formatPtDate('2026-10-15'), '15/10/2026');
assert.equal(contractsUtils.formatPtDate('2026-10-15T12:30:00Z'), '15/10/2026');
assert.equal(contractsUtils.formatPtDate('15/10/2026'), '15/10/2026');

console.log('OK: contracts-utils unit tests passed (3 suites)');
