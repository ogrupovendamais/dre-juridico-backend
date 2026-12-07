import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const dreUtils = require('../../web/modules/dre-utils.js');

const sampleEntries = [
  { id: 1, data: '2026-10-05', tipo: 'receita', descricao: 'Honorários mensais', valor: 10000, nature_id: 'REC', area: 'Cível', customer_name: 'Cliente A' },
  { id: 2, data: '2026-10-08', tipo: 'deducao', descricao: 'ISS / Simples', valor: 1000, nature_id: 'DED' },
  { id: 3, data: '2026-10-10', tipo: 'custo', descricao: 'Custas processuais', valor: 500, nature_id: 'CUS' },
  { id: 4, data: '2026-10-12', tipo: 'despesa', descricao: 'Licença software jurídico', valor: 400, nature_id: 'TEC' },
  { id: 5, data: '2026-10-14', tipo: 'despesa', descricao: 'Folha equipe associada', valor: 2000, nature_id: 'FOLHA' },
  { id: 6, data: '2026-10-16', tipo: 'despesa', descricao: 'Campanha Google Ads', valor: 600, nature_id: 'MKT' },
  { id: 7, data: '2026-10-18', tipo: 'despesa', descricao: 'Aluguel sala', valor: 1000, nature_id: 'ADMIN' },
  { id: 8, data: '2026-10-19', tipo: 'despesa', descricao: 'Material de copa', valor: 200, nature_id: 'OUT' },
  { id: 9, data: '2026-10-20', tipo: 'patrimonial', descricao: 'Distribuição sócios', valor: 1500, nature_id: 'PAT' },
  { id: 10, data: '2026-09-25', tipo: 'receita', descricao: 'Mês anterior', valor: 9999, nature_id: 'REC' }
];

const sampleContracts = [
  { id: 'c1', signed_date: '2026-10-02', origin: 'marketing', label: 'Lead site' },
  { id: 'c2', signed_date: '2026-10-11', origin: '', label: 'Campanha SEO' },
  { id: 'c3', created_at: '2026-10-15T10:00:00Z', origin: 'atendimento', label: 'Indicação' },
  { id: 'c4', signed_date: '2026-09-20', origin: 'marketing', label: 'Mês anterior' }
];

// 1. calculateDREFromEntries — competência 2026-10
const res = dreUtils.calculateDREFromEntries(sampleEntries, '2026-10', sampleContracts, false);
assert.equal(res.competencia, '2026-10');
assert.equal(res.dre.receita_bruta, 10000);
assert.equal(res.dre.deducoes_receita, 1000);
assert.equal(res.dre.receita_liquida, 9000);
assert.equal(res.dre.custos_servicos, 500);
assert.equal(res.dre.resultado_bruto, 8500);

assert.equal(res.dre.despesas_operacionais.tecnologicas, 400);
assert.equal(res.dre.despesas_operacionais.pessoal, 2000);
assert.equal(res.dre.despesas_operacionais.comerciais_oab, 600);
assert.equal(res.dre.despesas_operacionais.administrativas, 1200);
assert.equal(res.dre.despesas_operacionais.total, 4200);

assert.equal(res.dre.resultado_operacional_ebit, 4300);
assert.equal(res.dre.resultado_liquido_exercicio, 4300);
assert.ok(Math.abs(res.dre.margem_liquida_pct - (4300 / 9000) * 100) < 1e-9);

// CAC metrics (2 marketing contracts, 1 atendimento contract in 2026-10)
assert.equal(res.dre.cac.total_contratos, 3);
assert.equal(res.dre.cac.contratos_marketing, 2);
assert.equal(res.dre.cac.contratos_atendimento, 1);
assert.equal(res.dre.cac.cac_unitario, 300);
assert.equal(res.dre.cac_operacional.cac_unitario, 4200);
assert.equal(res.dre.cac_total.despesas_totais_cac, 4800);
assert.equal(res.dre.cac_total.cac_unitario, 1600);

// Patrimonial (não transita na DRE)
assert.equal(res.operacoes_nao_dre_patrimoniais.total, 1500);
assert.equal(res.operacoes_nao_dre_patrimoniais.detalhes[0].qtd_lancamentos, 1);

// 2. calculateDREFromEntries — isPurged = true
const purgedRes = dreUtils.calculateDREFromEntries(sampleEntries, '2026-10', sampleContracts, true);
assert.equal(purgedRes.dre.receita_bruta, 0);
assert.equal(purgedRes.dre.resultado_liquido_exercicio, 0);
assert.equal(purgedRes.operacoes_nao_dre_patrimoniais.total, 0);

// 3. filterEntriesForDreGroup
const g01 = dreUtils.filterEntriesForDreGroup(sampleEntries, 'G01', '2026-10');
assert.equal(g01.length, 1);
assert.equal(g01[0].amount, 10000);
assert.equal(g01[0].operation_type, 'RECEITA');
assert.equal(g01[0].customer_name, 'Cliente A');

const g01g02 = dreUtils.filterEntriesForDreGroup(sampleEntries, 'G01,G02', '2026-10');
assert.equal(g01g02.length, 2);

const g04 = dreUtils.filterEntriesForDreGroup(sampleEntries, 'G04', '2026-10');
assert.equal(g04.length, 1);
assert.equal(g04[0].id, 5);

const g06 = dreUtils.filterEntriesForDreGroup(sampleEntries, 'G06', '2026-10');
assert.equal(g06.length, 1);
assert.equal(g06[0].id, 6);

const g07 = dreUtils.filterEntriesForDreGroup(sampleEntries, 'G07', '2026-10');
assert.equal(g07.length, 1);
assert.equal(g07[0].id, 4);

const g08 = dreUtils.filterEntriesForDreGroup(sampleEntries, 'G08', '2026-10');
assert.equal(g08.length, 5);

const g11 = dreUtils.filterEntriesForDreGroup(sampleEntries, 'G11', '2026-10');
assert.equal(g11.length, 1);
assert.equal(g11[0].id, 9);

// 4. Integração completa com naturezas (G01..G10, G99), subcategorias e áreas de atuação
const sampleNatures = [
  { id: 'NAT_0101', group_id: 'G01', code: '01.01', name: 'Honorários fixos', subcategories: [{ id: 'SUB_1', name: 'Consultivo Mensal' }] },
  { id: 'NAT_0201', group_id: 'G02', code: '02.01', name: 'Tributos s/ faturamento', subcategories: [] },
  { id: 'NAT_0301', group_id: 'G03', code: '03.01', name: 'Correspondentes', subcategories: [] },
  { id: 'NAT_0403', group_id: 'G04', code: '04.03', name: 'Benefícios', subcategories: [{ id: 'SUB_2', name: 'Vale Alimentação' }] },
  { id: 'NAT_0802', group_id: 'G08', code: '08.02', name: 'Despesas extraordinárias', subcategories: [] },
  { id: 'NAT_0901', group_id: 'G09', code: '09.01', name: 'Rendimentos financeiros', subcategories: [] },
  { id: 'NAT_0904', group_id: 'G09', code: '09.04', name: 'Tarifas bancárias', subcategories: [] },
  { id: 'NAT_1001', group_id: 'G10', code: '10.01', name: 'IRPJ', subcategories: [] },
  { id: 'NAT_9905', group_id: 'G99', code: '99.05', name: 'Distribuição de lucros', subcategories: [] }
];
const fullEntries = [
  { id: 'e1', data: '2026-11-01', tipo: 'receita', descricao: 'Contrato mensal', valor: 20000, nature_id: 'NAT_0101', subcategory_id: 'SUB_1', area: 'Empresarial' },
  { id: 'e2', data: '2026-11-02', tipo: 'despesa', descricao: 'DAS Simples', valor: 1200, nature_id: 'NAT_0201', area: 'Empresarial' },
  { id: 'e3', data: '2026-11-03', tipo: 'custo', descricao: 'Audiência BH', valor: 800, nature_id: 'NAT_0301', area: 'Trabalhista' },
  { id: 'e4', data: '2026-11-04', tipo: 'despesa', descricao: 'Vale refeição', valor: 500, nature_id: 'NAT_0403', subcategory_id: 'SUB_2', area: 'Geral' },
  { id: 'e5', data: '2026-11-05', tipo: 'despesa', descricao: 'Acordo extra', valor: 300, nature_id: 'NAT_0802', area: 'Cível' },
  { id: 'e6', data: '2026-11-06', tipo: 'receita', descricao: 'CDB Banco', valor: 400, nature_id: 'NAT_0901', area: 'Geral' },
  { id: 'e7', data: '2026-11-07', tipo: 'despesa', descricao: 'Taxa boleto', valor: 100, nature_id: 'NAT_0904', area: 'Empresarial' },
  { id: 'e8', data: '2026-11-08', tipo: 'despesa', descricao: 'DARF IRPJ', valor: 1000, nature_id: 'NAT_1001', area: 'Geral' },
  { id: 'e9', data: '2026-11-09', tipo: 'patrimonial', descricao: 'Retirada sócio', valor: 5000, nature_id: 'NAT_9905', area: 'Geral' }
];
const fullDre = dreUtils.calculateDREFromEntries(fullEntries, '2026-11', [], false, sampleNatures);
assert.equal(fullDre.dre.receita_bruta, 20000);
assert.equal(fullDre.dre.deducoes_receita, 1200);
assert.equal(fullDre.dre.receita_liquida, 18800);
assert.equal(fullDre.dre.custos_servicos, 800);
assert.equal(fullDre.dre.despesas_operacionais.pessoal, 500);
assert.equal(fullDre.dre.despesas_operacionais.outras, 300);
assert.equal(fullDre.dre.resultado_financeiro, 300);
assert.equal(fullDre.dre.tributos_sobre_lucro, 1000);
assert.equal(fullDre.dre.resultado_liquido_exercicio, 16500);
assert.equal(fullDre.operacoes_nao_dre_patrimoniais.total, 5000);
assert.ok(fullDre.resultado_por_area.some(a => a.area === 'Empresarial' && a.receita === 20000 && a.deducao === 1200));
assert.ok(fullDre.resultado_por_area.some(a => a.area === 'Trabalhista' && a.custo === 800));

const g04Items = dreUtils.filterEntriesForDreGroup(fullEntries, 'G04', '2026-11', sampleNatures);
assert.equal(g04Items.length, 1);
assert.equal(g04Items[0].source, 'entry');
assert.equal(g04Items[0].nature_name, 'Benefícios');
assert.equal(g04Items[0].subcategory_name, 'Vale Alimentação');
assert.equal(g04Items[0].nature_code, '04.03');

console.log('OK: dre-utils unit tests passed (4 suites)');
