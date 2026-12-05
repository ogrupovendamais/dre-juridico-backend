import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const naturesUtils = require('../../web/modules/natures-utils.js');

// 1. getDeduplicatedNatures
const dedup = naturesUtils.getDeduplicatedNatures([
  { id: '1', group_id: 'G01', name: 'Honorários' },
  { id: '2', group_id: 'G01', name: ' honorários ' },
  { id: '3', group_id: 'G04', name: 'Honorários' },
  { id: '4', group_id: 'G01', name: '' },
  null
]);
assert.equal(dedup.length, 2);
assert.equal(dedup[0].id, '1');
assert.equal(dedup[1].id, '3');

// 2. getEffectiveNatureOperationType
assert.equal(naturesUtils.getEffectiveNatureOperationType(''), 'receita');
assert.equal(naturesUtils.getEffectiveNatureOperationType(null), 'receita');
assert.equal(naturesUtils.getEffectiveNatureOperationType('despesa'), 'despesa');

// 3. renderNatureOptionsHtml
assert.equal(naturesUtils.renderNatureOptionsHtml([], null, 'Escolha...'), '<option value="">Escolha...</option>');

const html = naturesUtils.renderNatureOptionsHtml([
  { id: 'n2', group_id: 'G01', group_code: 'G01', group_name: 'Receitas Brutas', code: '01.10', name: 'Êxito', is_system_default: 0 },
  { id: 'n1', group_id: 'G01', group_code: 'G01', group_name: 'Receitas Brutas', code: '01.02', name: 'Partido <Mensal>', is_system_default: 1 }
], 'n2');
assert.match(html, /<optgroup label="G01 - Receitas Brutas">/);
assert.ok(html.indexOf('01.02') < html.indexOf('01.10'));
assert.match(html, /value="n2" selected>01\.10 · Êxito \[Escritório\]<\/option>/);
assert.match(html, /Partido &lt;Mensal&gt;/);

// 4. getNextNatureCode
assert.equal(naturesUtils.getNextNatureCode('', []), '');
assert.equal(naturesUtils.getNextNatureCode('G05', []), '05.01');
assert.equal(naturesUtils.getNextNatureCode('G01', [
  { code: '01.01' },
  { code: '01.02' },
  { code: '02.05' }
]), '01.03');

console.log('OK: natures-utils unit tests passed (4 suites)');
