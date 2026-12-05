import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const entriesView = require('../../web/modules/entries-view.js');

const t = { receita: 15000, custo: 2000, despesa: 3000, patrimonial: 1000, resultado: 10000, margem: 66.7, count: 3 };
const sampleEntries = [
  { id: 1, data: '2026-12-05', descricao: 'Honorários', area: 'Cível', tipo: 'receita', valor: 15000 },
  { id: 2, data: '2026-12-06', descricao: 'Custas', area: 'Cível', tipo: 'custo', valor: 2000 },
  { id: 3, data: '2026-12-07', descricao: 'Aluguel', area: 'Admin', tipo: 'despesa', valor: 3000 }
];

// 1. buildSummaryCardsHtml
const sumHtml = entriesView.buildSummaryCardsHtml(t, '2026-12');
assert.match(sumHtml, /Receitas/);
assert.match(sumHtml, /15\.000,00/);

// 2. buildRunwayCardHtml (vazio vs com superávit)
assert.match(entriesView.buildRunwayCardHtml([], t, '2026-12'), /Base Limpa/);
const rwHtml = entriesView.buildRunwayCardHtml(sampleEntries, t, '2026-12');
assert.match(rwHtml, /2\.0 Meses/);

// 3. buildBarsHtml (vazio vs populado)
assert.match(entriesView.buildBarsHtml({ receita: 0, custo: 0, despesa: 0, patrimonial: 0 }), /Nenhum lançamento registrado/);
assert.match(entriesView.buildBarsHtml(t), /barline/);

// 4. buildHighlightsHtml
const hiHtml = entriesView.buildHighlightsHtml(sampleEntries, t, '2026-12');
assert.match(hiHtml, /Cível/);
assert.match(hiHtml, /66,7%/);

// 5. buildEntriesTableRowsHtml + buildDreSimplifiedRowsHtml + buildDiagnosticsHtml
const rowsHtml = entriesView.buildEntriesTableRowsHtml(sampleEntries, true);
assert.match(rowsHtml, /data-edit-entry="3"/);
assert.equal(entriesView.buildEntriesTableRowsHtml([], false).includes('Nenhum lançamento'), true);
assert.match(entriesView.buildDreSimplifiedRowsHtml(t), /Resultado gerencial simplificado/);
assert.match(entriesView.buildDiagnosticsHtml(t), /66,7%/);

console.log('OK: entries-view unit tests passed (5 suites)');
