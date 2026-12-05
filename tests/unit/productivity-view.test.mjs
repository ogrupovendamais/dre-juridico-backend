import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const prodView = require('../../web/modules/productivity-view.js');

const mgmtData = {
  mes_selecionado: '2026-12',
  mes_anterior: '2026-11',
  comparativo: {
    atual: { receita_centavos: 10000000, custo_centavos: 2000000, despesa_centavos: 3000000, resultado_centavos: 5000000 },
    anterior: { receita_centavos: 8000000 },
    variacao_receita_pct: 25.0
  },
  meta: { receita_centavos: 9000000, atingimento_pct: 111.1, diferenca_centavos: 1000000 },
  areas_selecionadas: {
    'Cível': { receita_centavos: 6000000, custo_centavos: 500000, despesa_centavos: 500000, resultado_parcial_centavos: 5000000 }
  }
};

// 1. buildManagementTotalsHtml
const totHtml = prodView.buildManagementTotalsHtml(mgmtData);
assert.match(totHtml, /Meta Superada/);
assert.match(totHtml, /90\.000,00/);

// 2. buildManagementComparisonHtml
const cmpHtml = prodView.buildManagementComparisonHtml(mgmtData, '2026-12');
assert.match(cmpHtml, /2026-12/);
assert.match(cmpHtml, /25,0% de variação/);

// 3. buildManagementAreasHtml
const areasHtml = prodView.buildManagementAreasHtml(mgmtData);
assert.match(areasHtml, /🏛️ Cível/);
assert.match(areasHtml, /Alta Rentabilidade/);
assert.match(prodView.buildManagementAreasHtml({ areas_selecionadas: {} }), /Nenhum título atribuído/);

// 4. buildProdSummaryHtml
const prodData = {
  totals: { minutes: 150, cost_hours_cents: 30000 },
  contracts: [{
    label: 'Contrato Alpha',
    minutes: 150,
    cost_hours_cents: 30000,
    revenue_titles_cents: 100000,
    candidate_margin_pct: 70,
    professionals: [{ name: 'Dra. Ana (Sócia)', minutes: 150, cost_hours_cents: 30000 }]
  }],
  professionals: [{
    professional_id: 'pro-1',
    minutes: 150,
    cost_hours_cents: 30000,
    contracts: [{ label: 'Contrato Alpha' }]
  }]
};
const sumHtml = prodView.buildProdSummaryHtml(prodData, 100000, '70.0');
assert.match(sumHtml, /70\.0%/);
assert.match(sumHtml, /300,00/);

// 5. buildProdContractsTableHtml
const ctHtml = prodView.buildProdContractsTableHtml(prodData.contracts);
assert.match(ctHtml, /Contrato Alpha/);
assert.match(ctHtml, /\+70%/);
assert.match(ctHtml, /Dra\. Ana/);

// 6. buildProdProfessionalsGridHtml
const prosGrid = prodView.buildProdProfessionalsGridHtml([
  { id: 'pro-1', name: 'Dra. Ana', hourly_cost_cents: 12000 }
], prodData, '2026-12');
assert.match(prosGrid, /Dra\. Ana/);
assert.match(prosGrid, /100% das horas/);
assert.match(prosGrid, /1 contrato\(s\)/);

console.log('OK: productivity-view unit tests passed (6 suites)');
