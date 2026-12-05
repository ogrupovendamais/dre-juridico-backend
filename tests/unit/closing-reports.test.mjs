import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const closingReports = require('../../web/modules/closing-reports.js');

const closing = {
  monthStr: '2026-12',
  lastDay: 31,
  isCustomCutoff: false,
  formattedClosingDate: '31/12/2026',
  competenceLabel: 'Dezembro de 2026',
  generationTimestamp: '31/12/2026 às 18:00',
  officeName: 'Banca Teste'
};

// 1. buildHealthReportConfig
const healthCfg = closingReports.buildHealthReportConfig({
  leads: 20,
  contracts: 5,
  sla: 10,
  sources: { ads: 10, organic: 4, referral: 4, other: 2 }
}, closing);
assert.equal(healthCfg.type, 'Saude_Funil');
assert.equal(healthCfg.kpis[1].value, '20');
assert.match(healthCfg.kpis[2].sub, /25\.0%/);
assert.match(healthCfg.sections[0].contentHtml, /Anúncios Online/);

// 2. buildHoursReportConfig (schema /api/productivity com professionals)
const hoursCfg = closingReports.buildHoursReportConfig({
  totals: { entries_count: 3 },
  professionals: [
    { name: 'Dra. Ana', minutes: 120, cost_cents: 30000, entries_count: 2 },
    { name: 'Dr. Bruno', minutes: 60, cost_cents: 15000, entries_count: 1 }
  ]
}, closing, null);
assert.equal(hoursCfg.kpis[1].value, '3.0h');
assert.match(hoursCfg.kpis[3].value, /450,00/);
assert.match(hoursCfg.sections[0].contentHtml, /Dra\. Ana/);

// 3. buildStagesReportConfig (schema /api/productivity/stages com contracts[].stages)
const stagesCfg = closingReports.buildStagesReportConfig({
  contracts: [{
    stages: [
      { stage_name: 'Petição Inicial', cost_cents: 150000 },
      { stage_name: 'Audiência', cost_cents: 225000 }
    ]
  }]
}, closing);
assert.equal(stagesCfg.kpis[1].value, '2');
assert.match(stagesCfg.kpis[3].value, /3\.750,00/);

// 4. buildManagementReportConfig (schema /api/management)
const mgmtCfg = closingReports.buildManagementReportConfig({
  meta: { receita_centavos: 10000000 },
  comparativo: { atual: { receita_centavos: 8000000, custos_centavos: 1000000, despesas_centavos: 2000000 } },
  areas_selecionadas: [{ area: 'Cível', receita: 50000, custo: 15000 }]
}, closing);
assert.match(mgmtCfg.kpis[1].value, /100\.000,00/);
assert.match(mgmtCfg.kpis[2].value, /80\.000,00/);
assert.match(mgmtCfg.kpis[4].value, /50\.000,00/);

// 5. buildClosingDocumentHtml
const docHtml = closingReports.buildClosingDocumentHtml(healthCfg);
assert.match(docHtml, /<!doctype html>/i);
assert.match(docHtml, /Banca Teste/);
assert.match(docHtml, /31\/12\/2026/);
assert.match(docHtml, /Demonstrativo de Fechamento Comercial/);

console.log('OK: closing-reports unit tests passed (5 suites)');
