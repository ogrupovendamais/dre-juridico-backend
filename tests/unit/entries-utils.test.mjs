import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const entriesUtils = require('../../web/modules/entries-utils.js');

const natures = [
  { id: 10, name: 'Honorários Mensais' },
  { id: 20, name: 'Software Jurídico' },
  { id: 30, name: 'Custas Processuais' }
];

const entries = [
  { id: 1, data: '2026-10-05', tipo: 'receita', descricao: 'Contrato Alpha', area: 'Cível', nature_id: 10, valor: 5000 },
  { id: 2, data: '2026-10-12', tipo: 'despesa', descricao: 'Licença ERP', area: 'TI', nature_id: 20, valor: 400 },
  { id: 3, data: '2026-10-18', tipo: 'custo', descricao: 'Guia judicial', area: 'Trabalhista', nature_id: 30, valor: 150 },
  { id: 4, data: '2026-09-28', tipo: 'receita', descricao: 'Contrato Beta', area: 'Cível', nature_id: 10, valor: 3000 }
];

// 1. getEntryNatureName
assert.equal(entriesUtils.getEntryNatureName(entries[0], natures), 'Honorários Mensais');
assert.equal(entriesUtils.getEntryNatureName({ nature_id: 999 }, natures), '');
assert.equal(entriesUtils.getEntryNatureName(null, natures), '');

// 2. filterEntriesList — busca textual incluindo nome da natureza
const byNatureText = entriesUtils.filterEntriesList(entries, { q: 'software' }, natures);
assert.equal(byNatureText.length, 1);
assert.equal(byNatureText[0].id, 2);

// 3. filterEntriesList — kind === 'saidas' (despesa + custo)
const saidas = entriesUtils.filterEntriesList(entries, { kind: 'saidas' }, natures);
assert.deepEqual(saidas.map(e => e.id), [2, 3]);

// 4. filterEntriesList — competência e intervalo de datas
const octRange = entriesUtils.filterEntriesList(entries, { month: '2026-10', dateFrom: '2026-10-10', dateTo: '2026-10-15' }, natures);
assert.deepEqual(octRange.map(e => e.id), [2]);

// 5. filterEntriesList — natureId
const byNatureId = entriesUtils.filterEntriesList(entries, { natureId: '10' }, natures);
assert.deepEqual(byNatureId.map(e => e.id), [1, 4]);

console.log('OK: entries-utils unit tests passed (5 suites)');
