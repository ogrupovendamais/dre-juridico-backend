import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const dreView = require('../../web/modules/dre-view.js');
const dreUtils = require('../../web/modules/dre-utils.js');

const sampleEntries = [
  { id: 1, data: '2026-12-05', tipo: 'receita', descricao: 'Honorários', valor: 20000 },
  { id: 2, data: '2026-12-06', tipo: 'despesa', descricao: 'Marketing Google Ads', valor: 1000 },
  { id: 3, data: '2026-12-07', tipo: 'despesa', descricao: 'Aluguel sede', valor: 4000 },
  { id: 4, data: '2026-12-08', tipo: 'patrimonial', descricao: 'Distribuição sócios', valor: 2500 }
];
const sampleContracts = [
  { id: 'c1', signed_date: '2026-12-01', origin: 'marketing', contract_value: 8000 },
  { id: 'c2', signed_date: '2026-12-02', origin: 'atendimento', contract_value: 12000 }
];

const res = dreUtils.calculateDREFromEntries(sampleEntries, '2026-12', sampleContracts, false);

// 1. computeCacSummary
const summary = dreView.computeCacSummary(
  sampleContracts,
  '2026-12',
  res.dre.cac,
  res.dre.cac_operacional,
  res.dre.receita_bruta
);
assert.equal(summary.initialMkt, 1);
assert.equal(summary.initialDesk, 1);
assert.equal(summary.totCount, 2);
assert.equal(summary.mktUnit, 1000);
assert.equal(summary.deskUnit, 5000);
assert.equal(summary.mktPct, '5.00');
assert.match(summary.mktStatus, /Dentro da faixa recomendada/);

// 2. buildDreStatementHtml
const stmtHtml = dreView.buildDreStatementHtml(res, summary);
assert.match(stmtHtml, /RECEITA BRUTA DE SERVIÇOS JURÍDICOS \(G01\)/);
assert.match(stmtHtml, /data-dre-target="G06"/);
assert.match(stmtHtml, /1\. CAC Comercial/);

// 3. buildCacAccordionHtml
const cacHtml = dreView.buildCacAccordionHtml(summary);
assert.match(cacHtml, /cac-card-mkt/);
assert.match(cacHtml, /cac-card-desk/);
assert.match(cacHtml, /cac-card-tot/);
assert.match(cacHtml, /Quadro Comparativo por Canal/);

// 4. buildNonDreOperationsHtml
assert.equal(dreView.buildNonDreOperationsHtml({ total: 0, detalhes: [] }), '');
const nonDreHtml = dreView.buildNonDreOperationsHtml(res.operacoes_nao_dre_patrimoniais);
assert.match(nonDreHtml, /Operações Patrimoniais/);
assert.match(nonDreHtml, /G11/);

// 5. buildCompleteDreHtml
const fullHtml = dreView.buildCompleteDreHtml(res, sampleContracts, '2026-12', 'Banca Teste');
assert.match(fullHtml, /Banca Teste/);
assert.match(fullHtml, /DEMONSTRAÇÃO DO RESULTADO DO EXERCÍCIO/);
assert.match(fullHtml, /print-signatures/);

console.log('OK: dre-view unit tests passed (5 suites)');
