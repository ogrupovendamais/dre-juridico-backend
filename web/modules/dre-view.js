(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.DRE_DreView = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function resolveHelpers(deps) {
    const d = deps || {};
    const core = (typeof globalThis !== 'undefined' && globalThis.DRE_CoreUtils) ? globalThis.DRE_CoreUtils : {};
    const esc = typeof d.esc === 'function'
      ? d.esc
      : (typeof core.esc === 'function'
        ? core.esc
        : (v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))));
    const money = typeof d.money === 'function'
      ? d.money
      : (typeof core.money === 'function'
        ? core.money
        : (v => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })));
    return { esc, money, fmt: v => money(v || 0) };
  }

  function isMarketingContract(c) {
    if (!c) return false;
    if (c.origin === 'marketing' || c.origin === 'mkt') return true;
    if (c.origin === 'atendimento' || c.origin === 'desk') return false;
    const l = (c.label || '').toLowerCase();
    return l.includes('alpha') || l.includes('tech') || l.includes('mega') || l.includes('mkt') || l.includes('marketing');
  }

  function computeCacSummary(contracts, month, cac, cacOp, receitaBruta) {
    const activeContracts = (Array.isArray(contracts) && contracts.length) ? contracts.filter(c => {
      if (!month) return true;
      const sDate = c.signed_date || (c.created_at ? c.created_at.slice(0, 10) : '');
      return sDate ? sDate.slice(0, 7) === month : true;
    }) : [];

    const mktContracts = activeContracts.filter(isMarketingContract);
    const deskContracts = activeContracts.filter(c => !isMarketingContract(c));

    const initialMkt = mktContracts.length > 0 ? mktContracts.length : (cac.contratos_marketing || 0);
    const initialDesk = deskContracts.length > 0 ? deskContracts.length : (cac.contratos_atendimento || 0);
    const totCount = initialMkt + initialDesk;

    const mktValTotal = mktContracts.reduce((sum, c) => sum + (c.contract_value || 0), 0);
    const deskValTotal = deskContracts.reduce((sum, c) => sum + (c.contract_value || 0), 0);
    const totalContractsVal = mktValTotal + deskValTotal;

    const mktTicketMedio = initialMkt > 0 ? (mktValTotal / initialMkt) : 0;
    const deskTicketMedio = initialDesk > 0 ? (deskValTotal / initialDesk) : 0;
    const totalTicketMedio = totCount > 0 ? (totalContractsVal / totCount) : 0;

    const mktExp = cac.despesas_comerciais_g06 || 0;
    const deskExp = cacOp.despesas_escritorio_total || 0;
    const totExp = mktExp + deskExp;
    const recBruta = receitaBruta || 0;

    const mktUnit = initialMkt > 0 ? (mktExp / initialMkt) : 0;
    const deskUnit = initialDesk > 0 ? (deskExp / initialDesk) : 0;
    const totUnit = totCount > 0 ? (totExp / totCount) : 0;

    const mktPct = recBruta > 0 ? ((mktExp / recBruta) * 100).toFixed(2) : '0.00';
    const deskPct = recBruta > 0 ? ((deskExp / recBruta) * 100).toFixed(2) : '0.00';
    const totPct = recBruta > 0 ? ((totExp / recBruta) * 100).toFixed(2) : '0.00';

    let mktStatus = 'Dentro da faixa recomendada (3% a 10% da receita bruta)';
    if (initialMkt === 0) mktStatus = 'Nenhum contrato atribuído à captação de marketing no período.';
    else if (parseFloat(mktPct) > 20) mktStatus = 'Investimento comercial superior a 20% da receita bruta; avalie o CAC por campanha.';
    else if (parseFloat(mktPct) > 10) mktStatus = 'Atenção ao investimento comercial (10% a 20% da receita bruta).';

    let deskStatus = 'Faixa equilibrada de sustentação operacional para escritórios (30% a 50%)';
    if (initialDesk === 0) deskStatus = 'Nenhum contrato atribuído ao atendimento/balcão no período.';
    else if (parseFloat(deskPct) > 65) deskStatus = 'Sobrecarga operacional crítica (> 65% da receita consumida em estrutura).';
    else if (parseFloat(deskPct) > 50) deskStatus = 'Atenção ao custo estrutural e despesas administrativas (50% a 65%).';
    else if (parseFloat(deskPct) <= 30) deskStatus = 'Estrutura operacional altamente enxuta e escalável (<= 30% da receita bruta).';

    let totStatus = 'Equilíbrio financeiro e alta sustentabilidade (<= 40% da receita em aquisição e suporte).';
    if (totCount === 0) totStatus = 'Sem contratos no período para rateio do CAC total consolidado.';
    else if (parseFloat(totPct) > 60) totStatus = 'Atenção: custos globais de captação e sustentação superam 60% da receita bruta.';
    else if (parseFloat(totPct) > 40) totStatus = 'Faixa moderada de sustentação global dos contratos (40% a 60% da receita bruta).';

    return {
      initialMkt, initialDesk, totCount,
      mktValTotal, deskValTotal, totalContractsVal,
      mktTicketMedio, deskTicketMedio, totalTicketMedio,
      mktExp, deskExp, totExp,
      mktUnit, deskUnit, totUnit,
      mktPct, deskPct, totPct,
      mktStatus, deskStatus, totStatus
    };
  }

  function buildDreBtn(target, title, esc) {
    return `
      <button type="button" class="btn-action edit dre-item-btn" data-dre-target="${target}" data-dre-title="${esc(title)}" title="Ver lista de lançamentos que compõem este resultado" aria-label="Ver lançamentos de ${esc(title)}" style="padding:2px 7px;font-size:11px;font-weight:600;margin-left:8px;vertical-align:middle;display:inline-flex;align-items:center;gap:4px;">
        <span>📋</span> Lista
      </button>
    `;
  }

  function buildDreStatementHtml(res, s, deps) {
    const { esc, fmt } = resolveHelpers(deps);
    const d = res.dre;
    const dreBtn = (target, title) => buildDreBtn(target, title, esc);

    return `
      <div class="tablewrap">
        <table class="dre-cascade-table">
          <thead>
            <tr class="dre-header-row">
              <th>Demonstração do Resultado do Exercício (CPC 00 / Jurídico)</th>
              <th class="num">Competência ${esc(res.competencia)}</th>
            </tr>
          </thead>
          <tbody>
            <tr class="dre-subtotal-row">
              <td><div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;"><span><strong>(1) RECEITA BRUTA DE SERVIÇOS JURÍDICOS (G01)</strong></span>${dreBtn('G01', '(1) Receita Bruta de Serviços Jurídicos (G01)')}</div></td>
              <td class="num"><strong>${fmt(d.receita_bruta)}</strong></td>
            </tr>
            <tr>
              <td style="padding-left:28px;"><div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;"><span>(-) Deduções da Receita Bruta (Tributos Faturamento / Glosas) (G02)</span>${dreBtn('G02', 'Deduções da Receita Bruta (G02)')}</div></td>
              <td class="num negative" style="color:#c5221f;">-${fmt(d.deducoes_receita)}</td>
            </tr>
            <tr class="dre-subtotal-row" style="background:#eef6fc;">
              <td><div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;"><span><strong>(=) RECEITA OPERACIONAL LÍQUIDA</strong></span>${dreBtn('G01,G02', 'Receita Operacional Líquida (G01 e G02)')}</div></td>
              <td class="num"><strong>${fmt(d.receita_liquida)}</strong></td>
            </tr>
            <tr>
              <td style="padding-left:28px;"><div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;"><span>(-) Custos dos Serviços Jurídicos (Correspondentes / Custas / Perícias) (G03)</span>${dreBtn('G03', 'Custos dos Serviços Jurídicos (G03)')}</div></td>
              <td class="num negative" style="color:#c5221f;">-${fmt(d.custos_servicos)}</td>
            </tr>
            <tr class="dre-subtotal-row" style="background:#e8f0fe;">
              <td><div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;"><span><strong>(=) RESULTADO BRUTO</strong></span>${dreBtn('G01,G02,G03', 'Resultado Bruto (G01 a G03)')}</div></td>
              <td class="num"><strong>${fmt(d.resultado_bruto)}</strong></td>
            </tr>
            <tr class="dre-header-row">
              <td><div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;"><span><strong>(-) DESPESAS OPERACIONAIS</strong></span>${dreBtn('G04,G05,G06,G07,G08', 'Despesas Operacionais Globais (G04 a G08)')}</div></td>
              <td class="num"></td>
            </tr>
            <tr>
              <td style="padding-left:28px;"><div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;"><span>· Despesas com Pessoal Administrativo e Apoio (G04)</span>${dreBtn('G04', 'Despesas com Pessoal Administrativo (G04)')}</div></td>
              <td class="num">-${fmt(d.despesas_operacionais.pessoal)}</td>
            </tr>
            <tr>
              <td style="padding-left:28px;"><div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;"><span>· Despesas Administrativas e Ocupação (Aluguel, Energia, Água) (G05)</span>${dreBtn('G05', 'Despesas Administrativas e Ocupação (G05)')}</div></td>
              <td class="num">-${fmt(d.despesas_operacionais.administrativas)}</td>
            </tr>
            <tr>
              <td style="padding-left:28px;"><div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;"><span>· Despesas Comerciais e Marketing Jurídico (Conforme Provimento OAB) (G06)</span>${dreBtn('G06', 'Despesas Comerciais e Marketing Jurídico (G06)')}</div></td>
              <td class="num">-${fmt(d.despesas_operacionais.comerciais_oab)}</td>
            </tr>
            <tr>
              <td style="padding-left:28px;"><div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;"><span>· Despesas Tecnológicas, Softwares Jurídicos e Segurança (G07)</span>${dreBtn('G07', 'Despesas Tecnológicas e Segurança (G07)')}</div></td>
              <td class="num">-${fmt(d.despesas_operacionais.tecnologicas)}</td>
            </tr>
            <tr>
              <td style="padding-left:28px;"><div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;"><span>· Outras Receitas / Despesas Operacionais (G08)</span>${dreBtn('G08', 'Outras Receitas e Despesas Operacionais (G08)')}</div></td>
              <td class="num" style="color:${Number(d.despesas_operacionais.outras || 0) < 0 ? '#137333' : 'inherit'};">${Number(d.despesas_operacionais.outras || 0) < 0 ? '+' + fmt(Math.abs(d.despesas_operacionais.outras)) : '-' + fmt(d.despesas_operacionais.outras)}</td>
            </tr>
            <tr class="dre-subtotal-row" style="background:#f1f5f9;">
              <td><div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;"><span><strong>(=) RESULTADO OPERACIONAL ANTES DOS EFEITOS FINANCEIROS (EBIT)</strong></span>${dreBtn('G01,G02,G03,G04,G05,G06,G07,G08', 'Resultado Operacional EBIT')}</div></td>
              <td class="num"><strong>${fmt(d.resultado_operacional_ebit)}</strong></td>
            </tr>
            <tr>
              <td style="padding-left:28px;"><div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;"><span>(+/-) Resultado Financeiro Líquido (Rendimentos - Tarifas/Juros) (G09)</span>${dreBtn('G09', 'Resultado Financeiro Líquido (G09)')}</div></td>
              <td class="num" style="color:${Number(d.resultado_financeiro || 0) > 0 ? '#137333' : (Number(d.resultado_financeiro || 0) < 0 ? '#c5221f' : 'inherit')};">${Number(d.resultado_financeiro || 0) > 0 ? '+' + fmt(d.resultado_financeiro) : (Number(d.resultado_financeiro || 0) < 0 ? '-' + fmt(Math.abs(d.resultado_financeiro)) : fmt(0))}</td>
            </tr>
            <tr class="dre-subtotal-row">
              <td><div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;"><span><strong>(=) RESULTADO ANTES DOS TRIBUTOS SOBRE O LUCRO (LAIR)</strong></span>${dreBtn('G01,G02,G03,G04,G05,G06,G07,G08,G09', 'Resultado Antes dos Tributos (LAIR)')}</div></td>
              <td class="num"><strong>${fmt(d.resultado_antes_tributos_lair)}</strong></td>
            </tr>
            <tr>
              <td style="padding-left:28px;"><div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;"><span>(-) Provisão para IRPJ e CSLL sobre o Lucro (G10)</span>${dreBtn('G10', 'Provisão para IRPJ e CSLL (G10)')}</div></td>
              <td class="num">-${fmt(d.tributos_sobre_lucro)}</td>
            </tr>
            <tr class="dre-total-row">
              <td><div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;"><span><strong>(=) RESULTADO LÍQUIDO DO EXERCÍCIO (LUCRO/PREJUÍZO LÍQUIDO)</strong></span>${dreBtn('G01,G02,G03,G04,G05,G06,G07,G08,G09,G10', 'Resultado Líquido do Exercício')}</div></td>
              <td class="num"><strong style="font-size:16px;color:${d.resultado_liquido_exercicio >= 0 ? '#137333' : '#c5221f'};">${fmt(d.resultado_liquido_exercicio)}</strong></td>
            </tr>
            <tr>
              <td><em>Margem Líquida da Operação</em></td>
              <td class="num"><strong>${d.margem_liquida_pct}%</strong></td>
            </tr>
            <tr id="dre-row-cac-mkt" class="dre-subtotal-row" style="background:#f8fafc;border-top:2px solid #cbd5e1;">
              <td>
                <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;padding:2px 0;">
                  <div>
                    <strong style="color:#010E38;font-size:13px;">1. CAC Comercial (Marketing e Captação • G06)</strong>
                    <div id="dre-row-cac-mkt-sub" style="font-size:11px;color:#64748b;margin-top:2px;">Marketing (G06: ${fmt(s.mktExp)}) / <span class="cac-val-mkt-cnt">${s.initialMkt}</span> contratos via marketing · Vol. fechado (info): <strong id="dre-row-cac-mkt-vol" style="color:#059669;">${fmt(s.mktValTotal)}</strong></div>
                  </div>
                  ${dreBtn('G06', 'CAC Comercial (Marketing • G06)')}
                </div>
              </td>
              <td class="num">
                <strong id="dre-row-cac-mkt-val" style="font-size:15px;color:#010E38;"><span style="white-space:nowrap;">${fmt(s.mktUnit)}</span> <small style="font-size:11px;color:#64748b;font-weight:600;white-space:nowrap;">/ contrato</small></strong>
                <div id="dre-row-cac-mkt-pct" style="font-size:11px;color:#475569;font-weight:600;">${s.mktPct}% da receita bruta</div>
              </td>
            </tr>
            <tr id="dre-row-cac-desk" class="dre-subtotal-row" style="background:#f1f5f9;border-top:1px solid #e2e8f0;">
              <td>
                <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;padding:2px 0;">
                  <div>
                    <strong style="color:#010E38;font-size:13px;">2. CAC Atendimento do Escritório (Despesas Operacionais e Overhead)</strong>
                    <div id="dre-row-cac-desk-sub" style="font-size:11px;color:#64748b;margin-top:2px;">Despesas operacionais (Total: ${fmt(s.deskExp)}) / <span class="cac-val-desk-cnt">${s.initialDesk}</span> contratos via atendimento · Vol. fechado (info): <strong id="dre-row-cac-desk-vol" style="color:#925d00;">${fmt(s.deskValTotal)}</strong></div>
                  </div>
                  ${dreBtn('G04,G05,G06,G07,G08', 'Despesas Operacionais do Atendimento')}
                </div>
              </td>
              <td class="num">
                <strong id="dre-row-cac-desk-val" style="font-size:15px;color:#010E38;"><span style="white-space:nowrap;">${fmt(s.deskUnit)}</span> <small style="font-size:11px;color:#64748b;font-weight:600;white-space:nowrap;">/ contrato</small></strong>
                <div id="dre-row-cac-desk-pct" style="font-size:11px;color:#475569;font-weight:600;">${s.deskPct}% da receita bruta (Overhead)</div>
              </td>
            </tr>
            <tr id="dre-row-cac-tot" class="dre-subtotal-row" style="background:#e8eef6;border-top:2px solid #010E38;">
              <td>
                <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;padding:2px 0;">
                  <div>
                    <strong style="color:#010E38;font-size:13px;">3. CAC Total Consolidado (Marketing + Atendimento • DRE Geral)</strong>
                    <div id="dre-row-cac-tot-sub" style="font-size:11px;color:#475569;margin-top:2px;">Custo global (${fmt(s.totExp)}) / <span class="cac-val-tot-cnt">${s.totCount}</span> contratos totais · Vol. fechado total (info): <strong id="dre-row-cac-tot-vol" style="color:#137333;">${fmt(s.totalContractsVal)}</strong></div>
                  </div>
                  ${dreBtn('G04,G05,G06,G07,G08', 'CAC Total Consolidado')}
                </div>
              </td>
              <td class="num">
                <strong id="dre-row-cac-tot-val" style="font-size:15px;color:#010E38;"><span style="white-space:nowrap;">${fmt(s.totUnit)}</span> <small style="font-size:11px;color:#64748b;font-weight:600;white-space:nowrap;">/ contrato</small></strong>
                <div id="dre-row-cac-tot-pct" style="font-size:11px;color:#010E38;font-weight:700;">${s.totPct}% da receita bruta</div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>`;
  }

  function buildCacAccordionHtml(s, deps) {
    const { esc, fmt } = resolveHelpers(deps);
    const chevronSvg = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>';
    const mktRatio = s.mktValTotal > 0 ? ((s.mktExp / s.mktValTotal) * 100).toFixed(1) + '%' : '0.0%';
    const deskRatio = s.deskValTotal > 0 ? ((s.deskExp / s.deskValTotal) * 100).toFixed(1) + '%' : '0.0%';
    const totRatio = s.totalContractsVal > 0 ? ((s.totExp / s.totalContractsVal) * 100).toFixed(1) + '%' : '0.0%';

    return `
      <article class="panel" style="margin-top:16px;background:#ffffff;border:1px solid #dce4ee;border-radius:12px;padding:20px;">
        <div style="margin-bottom:20px;border-bottom:1px solid #e2e8f0;padding-bottom:14px;">
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <h3 style="margin:0;color:#010E38;font-size:17px;font-weight:800;">Indicadores de CAC & Sustentação de Contratos</h3>
            <span style="background:#010E38;color:#fff;font-size:11px;padding:3px 9px;border-radius:6px;font-weight:700;">DRE & Inteligência Comercial</span>
            <span style="background:#fef3c7;color:#b45309;font-size:11px;padding:3px 9px;border-radius:6px;font-weight:700;">Modo Informativo</span>
          </div>
          <p class="sub" style="margin:5px 0 0;font-size:12px;color:#64748b;">
            Diferenciação contábil e estratégica dos contratos gerados por <strong>Marketing</strong> e pelo <strong>Atendimento do Escritório</strong>, integrando os valores fechados de honorários em modo informativo para análise de ticket médio e retorno.
          </p>
        </div>

        <div id="cac-tabs-content">
          <div id="cac-card-mkt" class="cac-pane cac-accordion-pane open" style="margin-bottom:14px;background:#f8fafc;border:1px solid #dce4ee;border-left:4px solid #010E38;border-radius:10px;">
            <div class="cac-accordion-header" role="button" tabindex="0" aria-expanded="true" aria-controls="cac-body-mkt">
              <div style="flex:1;min-width:0;">
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                  <strong style="color:#010E38;font-size:14px;font-weight:700;">1. CAC Comercial (Marketing, Anúncios e Captação • Grupo G06)</strong>
                  <span style="font-size:10.5px;background:#e8eef6;color:#010E38;padding:2px 8px;border-radius:4px;font-weight:600;">Provimento CFOAB nº 205/2021</span>
                </div>
                <div style="font-size:11px;color:#64748b;margin-top:2px;">Origem: Tráfego pago, campanhas digitais, conteúdo educativo OAB e prospecção institucional.</div>
              </div>
              <div style="display:flex;align-items:center;gap:8px;flex-shrink:0;">
                <span class="cac-mobile-pill" style="background:#010E38;color:#fff;">${s.initialMkt} contr.</span>
                <span class="cac-accordion-chevron" aria-hidden="true">${chevronSvg}</span>
              </div>
            </div>
            <div id="cac-body-mkt" class="cac-accordion-body">
              <div class="cards">
                <article class="card"><div class="label">Investimento Comercial (G06)</div><strong style="font-size:15.5px;color:#010E38;">${fmt(s.mktExp)}</strong><div class="meta">Verba de marketing apurada</div></article>
                <article class="card" style="border:2px solid #010E38;box-shadow:0 2px 8px rgba(1,14,56,0.08);"><div style="display:flex;justify-content:space-between;align-items:center;"><span class="label" style="color:#010E38;font-weight:700;">Contratos via Marketing</span><span style="font-size:9.5px;background:#e8eef6;color:#010E38;padding:1px 5px;border-radius:4px;font-weight:700;">Automático</span></div><div style="display:flex;align-items:baseline;gap:5px;margin:2px 0;"><strong style="font-size:18px;color:#010E38;font-weight:800;" class="cac-val-mkt-cnt">${s.initialMkt}</strong><span style="font-size:11px;color:#64748b;font-weight:600;">contratos apurados</span></div><div class="meta" style="color:#475569;">Origem: Marketing</div></article>
                <article class="card"><div style="display:flex;justify-content:space-between;align-items:center;"><span class="label" style="color:#059669;font-weight:700;">Volume Fechado (Mkt)</span><span style="font-size:9.5px;background:#dcfce7;color:#15803d;padding:1px 5px;border-radius:4px;font-weight:700;">Informativo</span></div><strong id="cac-mkt-card-vol" style="font-size:15.5px;color:#059669;display:block;margin:2px 0;">${fmt(s.mktValTotal)}</strong><div class="meta">Ticket Médio: <strong id="cac-mkt-card-tkt" style="color:#059669;">${fmt(s.mktTicketMedio)}</strong></div></article>
                <article class="card"><div class="label">CAC Marketing Unitário</div><strong id="cac-mkt-card-unit" class="cac-unit-badge"><span class="cac-val-main">${fmt(s.mktUnit)}</span><span class="cac-val-suffix">/ contrato</span></strong><div class="meta">Custo por contrato captado</div></article>
                <article class="card"><div style="display:flex;justify-content:space-between;align-items:center;"><span class="label">CAC / Vol. Fechado</span><span style="font-size:9.5px;background:#fef3c7;color:#b45309;padding:1px 5px;border-radius:4px;font-weight:700;">Informativo</span></div><strong id="cac-mkt-card-ratio" style="font-size:15.5px;color:#010E38;display:block;margin:2px 0;">${mktRatio}</strong><div class="meta">Investimento s/ carteira</div></article>
                <article class="card"><div class="label">% da Receita Bruta DRE</div><strong id="cac-mkt-card-pct" style="font-size:15.5px;color:#010E38;display:block;margin:2px 0;">${s.mktPct}%</strong><div class="meta">Referência: 3% a 10%</div></article>
              </div>
              <div id="cac-mkt-status-box" class="card" style="font-size:12px;color:#334155;padding:8px 12px;border:1px solid #e2e8f0;border-radius:6px;">
                <strong>Diagnóstico de Captação:</strong> <span id="cac-mkt-status-text">${esc(s.mktStatus)}</span>
              </div>
            </div>
          </div>

          <div id="cac-card-desk" class="cac-pane cac-accordion-pane collapsed" style="margin-bottom:14px;background:#f8fafc;border:1px solid #dce4ee;border-left:4px solid #EBB52C;border-radius:10px;">
            <div class="cac-accordion-header" role="button" tabindex="0" aria-expanded="false" aria-controls="cac-body-desk">
              <div style="flex:1;min-width:0;">
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                  <strong style="color:#010E38;font-size:14px;font-weight:700;">2. CAC Atendimento do Escritório (Despesas Operacionais • G04 a G08)</strong>
                  <span style="font-size:10.5px;background:#fff8e6;color:#925d00;padding:2px 8px;border-radius:4px;font-weight:600;">Overhead & Retenção</span>
                </div>
                <div style="font-size:11px;color:#64748b;margin-top:2px;">Origem: Indicações, balcão, clientes da carteira, relacionamento e networking dos sócios.</div>
              </div>
              <div style="display:flex;align-items:center;gap:8px;flex-shrink:0;">
                <span class="cac-mobile-pill" style="background:#925d00;color:#fff;">${s.initialDesk} contr.</span>
                <span class="cac-accordion-chevron" aria-hidden="true">${chevronSvg}</span>
              </div>
            </div>
            <div id="cac-body-desk" class="cac-accordion-body">
              <div class="cards">
                <article class="card"><div class="label">Despesas do Escritório</div><strong style="font-size:15.5px;color:#010E38;">${fmt(s.deskExp)}</strong><div class="meta">G04 a G08 (pessoal, sede, TI)</div></article>
                <article class="card" style="border:2px solid #EBB52C;box-shadow:0 2px 8px rgba(235,181,44,0.15);"><div style="display:flex;justify-content:space-between;align-items:center;"><span class="label" style="color:#010E38;font-weight:700;">Contratos Atendimento</span><span style="font-size:9.5px;background:#fff8e6;color:#925d00;padding:1px 5px;border-radius:4px;font-weight:700;">Automático</span></div><div style="display:flex;align-items:baseline;gap:5px;margin:2px 0;"><strong style="font-size:18px;color:#010E38;font-weight:800;" class="cac-val-desk-cnt">${s.initialDesk}</strong><span style="font-size:11px;color:#64748b;font-weight:600;">contratos apurados</span></div><div class="meta" style="color:#475569;">Origem: Atendimento</div></article>
                <article class="card"><div style="display:flex;justify-content:space-between;align-items:center;"><span class="label" style="color:#925d00;font-weight:700;">Volume Fechado (Atend.)</span><span style="font-size:9.5px;background:#fef3c7;color:#b45309;padding:1px 5px;border-radius:4px;font-weight:700;">Informativo</span></div><strong id="cac-desk-card-vol" style="font-size:15.5px;color:#925d00;display:block;margin:2px 0;">${fmt(s.deskValTotal)}</strong><div class="meta">Ticket Médio: <strong id="cac-desk-card-tkt" style="color:#925d00;">${fmt(s.deskTicketMedio)}</strong></div></article>
                <article class="card"><div class="label">CAC Atendimento Unitário</div><strong id="cac-desk-card-unit" class="cac-unit-badge"><span class="cac-val-main">${fmt(s.deskUnit)}</span><span class="cac-val-suffix">/ contrato</span></strong><div class="meta">Custo estrutural por contrato</div></article>
                <article class="card"><div style="display:flex;justify-content:space-between;align-items:center;"><span class="label">CAC / Vol. Fechado</span><span style="font-size:9.5px;background:#fef3c7;color:#b45309;padding:1px 5px;border-radius:4px;font-weight:700;">Informativo</span></div><strong id="cac-desk-card-ratio" style="font-size:15.5px;color:#010E38;display:block;margin:2px 0;">${deskRatio}</strong><div class="meta">Custo operacional s/ contratos</div></article>
                <article class="card"><div class="label">% Receita Bruta (Overhead)</div><strong id="cac-desk-card-pct" style="font-size:15.5px;color:#010E38;display:block;margin:2px 0;">${s.deskPct}%</strong><div class="meta">Referência: 30% a 50%</div></article>
              </div>
              <div id="cac-desk-status-box" class="card" style="font-size:12px;color:#334155;padding:8px 12px;border:1px solid #e2e8f0;border-radius:6px;">
                <strong>Diagnóstico Operacional:</strong> <span id="cac-desk-status-text">${esc(s.deskStatus)}</span>
              </div>
            </div>
          </div>

          <div id="cac-card-tot" class="cac-pane cac-accordion-pane collapsed" style="padding:0;background:#f0f4f9;border:1px solid #cbd5e1;border-left:4px solid #137333;border-radius:10px;">
            <div class="cac-accordion-header" role="button" tabindex="0" aria-expanded="false" aria-controls="cac-body-tot">
              <div style="flex:1;min-width:0;">
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                  <strong style="color:#010E38;font-size:14px;font-weight:800;">3. CAC Total Consolidado do Escritório (Contexto Geral DRE)</strong>
                  <span style="font-size:10.5px;background:#e6f4ea;color:#137333;padding:2px 8px;border-radius:4px;font-weight:700;">Visão Unificada DRE</span>
                </div>
                <div style="font-size:11px;color:#475569;margin-top:2px;">Consolidação macroeconômica da banca que une a captação comercial e o suporte operacional sobre a totalidade de contratos.</div>
              </div>
              <div style="display:flex;align-items:center;gap:8px;flex-shrink:0;">
                <span class="cac-mobile-pill" style="background:#137333;color:#fff;">${s.totCount} total</span>
                <span class="cac-accordion-chevron" aria-hidden="true">${chevronSvg}</span>
              </div>
            </div>
            <div id="cac-body-tot" class="cac-accordion-body">
              <div class="cards">
                <article class="card"><div class="label">Investimento Global (G04 a G08)</div><strong id="cac-tot-card-exp" style="font-size:15.5px;color:#010E38;">${fmt(s.totExp)}</strong><div class="meta">Marketing + Despesas Escritório</div></article>
                <article class="card"><div class="label">Total de Contratos</div><div style="display:flex;align-items:baseline;gap:5px;margin:2px 0;"><strong id="cac-tot-card-cnt" style="font-size:17px;color:#010E38;font-weight:800;">${s.totCount} contratos</strong></div><div class="meta"><span class="cac-val-mkt-cnt">${s.initialMkt}</span> mkt + <span class="cac-val-desk-cnt">${s.initialDesk}</span> atend.</div></article>
                <article class="card"><div style="display:flex;justify-content:space-between;align-items:center;"><span class="label" style="color:#137333;font-weight:700;">Volume Total Fechado</span><span style="font-size:9.5px;background:#e6f4ea;color:#137333;padding:1px 5px;border-radius:4px;font-weight:700;">Informativo</span></div><strong id="cac-tot-card-vol" style="font-size:15.5px;color:#137333;display:block;margin:2px 0;">${fmt(s.totalContractsVal)}</strong><div class="meta">Ticket Médio Geral: <strong id="cac-tot-card-tkt" style="color:#137333;">${fmt(s.totalTicketMedio)}</strong></div></article>
                <article class="card" style="border:2px solid #137333;box-shadow:0 2px 8px rgba(19,115,51,0.12);"><div class="label" style="color:#137333;font-weight:700;">CAC Total Consolidado</div><strong id="cac-tot-card-unit" class="cac-unit-badge"><span class="cac-val-main">${fmt(s.totUnit)}</span><span class="cac-val-suffix">/ contrato</span></strong><div class="meta" style="color:#137333;font-weight:600;">Custo médio total por contrato</div></article>
                <article class="card"><div style="display:flex;justify-content:space-between;align-items:center;"><span class="label">CAC Global / Vol. Fechado</span><span style="font-size:9.5px;background:#fef3c7;color:#b45309;padding:1px 5px;border-radius:4px;font-weight:700;">Informativo</span></div><strong id="cac-tot-card-ratio" style="font-size:15.5px;color:#010E38;display:block;margin:2px 0;">${totRatio}</strong><div class="meta">Custo total s/ carteira</div></article>
                <article class="card"><div class="label">% Total s/ Receita Bruta</div><strong id="cac-tot-card-pct" style="font-size:15.5px;color:#010E38;display:block;margin:2px 0;">${s.totPct}%</strong><div class="meta">Captação + Suporte</div></article>
              </div>
              <div class="card" style="border:1px solid #cbd5e1;border-radius:8px;padding:12px;margin-bottom:12px;">
                <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px;">
                  <strong style="font-size:13px;color:var(--brand-navy,#010E38);">Quadro Comparativo por Canal de Originação (Contexto DRE & Fechamentos):</strong>
                  <span class="pill" style="font-size:10px;font-weight:700;background:#fef3c7;color:#b45309;">Modo Informativo Ativo</span>
                </div>
                <div class="tablewrap">
                  <table style="font-size:12px;margin:0;">
                    <thead><tr style="background:#f8fafc;"><th>Canal / Origem</th><th class="num">Investimento Alocado</th><th class="num">Contratos Atribuídos</th><th class="num">Vol. Fechado (Info)</th><th class="num">Ticket Médio</th><th class="num">CAC Unitário do Canal</th><th class="num">% s/ Receita Bruta</th></tr></thead>
                    <tbody>
                      <tr><td><strong>1. Canal Marketing (G06)</strong> <small style="display:block;color:#64748b;">Anúncios, SEO, mídias permitidas OAB</small></td><td class="num">${fmt(s.mktExp)}</td><td class="num"><strong class="cac-val-mkt-cnt">${s.initialMkt}</strong></td><td class="num"><strong id="cac-comp-mkt-vol" style="color:#059669;">${fmt(s.mktValTotal)}</strong></td><td class="num" id="cac-comp-mkt-tkt">${fmt(s.mktTicketMedio)}</td><td class="num"><strong id="cac-comp-mkt-unit">${fmt(s.mktUnit)}</strong></td><td class="num" id="cac-comp-mkt-pct">${s.mktPct}%</td></tr>
                      <tr><td><strong>2. Atendimento do Escritório</strong> <small style="display:block;color:#64748b;">Indicações, balcão e base interna</small></td><td class="num">${fmt(s.deskExp)}</td><td class="num"><strong class="cac-val-desk-cnt">${s.initialDesk}</strong></td><td class="num"><strong id="cac-comp-desk-vol" style="color:#925d00;">${fmt(s.deskValTotal)}</strong></td><td class="num" id="cac-comp-desk-tkt">${fmt(s.deskTicketMedio)}</td><td class="num"><strong id="cac-comp-desk-unit">${fmt(s.deskUnit)}</strong></td><td class="num" id="cac-comp-desk-pct">${s.deskPct}%</td></tr>
                      <tr style="background:#eef6fc;font-weight:700;"><td><strong>(=) CAC Médio Geral da Banca</strong> <small style="display:block;color:#010E38;">Consolidação geral da DRE</small></td><td class="num">${fmt(s.totExp)}</td><td class="num"><strong class="cac-val-tot-cnt">${s.totCount}</strong></td><td class="num"><strong id="cac-comp-tot-vol" style="color:#137333;">${fmt(s.totalContractsVal)}</strong></td><td class="num" id="cac-comp-tot-tkt">${fmt(s.totalTicketMedio)}</td><td class="num"><strong id="cac-comp-tot-unit" style="color:#010E38;">${fmt(s.totUnit)}</strong></td><td class="num" id="cac-comp-tot-pct" style="color:#010E38;">${s.totPct}%</td></tr>
                    </tbody>
                  </table>
                </div>
                <div style="font-size:11px;color:#64748b;margin-top:8px;">* <strong>Modo Informativo:</strong> Os volumes fechados e tickets médios refletem os valores declarados no cadastro de contratos para acompanhamento gerencial e inteligência de CAC, sem alterar a receita apurada da DRE.</div>
              </div>
              <div id="cac-tot-status-box" class="card" style="font-size:12px;color:#1e3a5f;padding:8px 12px;border:1px solid #cbd5e1;border-radius:6px;">
                <strong>Parecer Estratégico Consolidado:</strong> <span id="cac-tot-status-text">${esc(s.totStatus)}</span>
              </div>
            </div>
          </div>
        </div>
      </article>`;
  }

  function buildAreaBreakdownHtml(areas, deps) {
    if (!Array.isArray(areas) || areas.length === 0) return '';
    const { esc, fmt } = resolveHelpers(deps);
    return `
      <div class="panel" style="margin-top:16px;border:1px solid #dce4ee;background:#ffffff;border-radius:12px;padding:18px;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
          <div>
            <h3 style="margin:0;color:#010E38;font-size:16px;font-weight:800;">Resultado Gerencial por Área de Atuação</h3>
            <p class="sub" style="margin:3px 0 0 0;font-size:12px;color:#64748b;">Distribuição de receitas, custos, despesas e resultado líquido pelas áreas jurídicas lançadas no período.</p>
          </div>
          <span class="pill" style="font-size:11px;font-weight:700;background:#e8eef6;color:#010E38;">${areas.length} área${areas.length === 1 ? '' : 's'}</span>
        </div>
        <div class="tablewrap">
          <table>
            <thead>
              <tr>
                <th>Área de Atuação</th>
                <th class="num">Qtd.</th>
                <th class="num">Receitas</th>
                <th class="num">Custos (G03)</th>
                <th class="num">Despesas</th>
                <th class="num">Resultado</th>
                <th class="num">Margem</th>
                <th class="num">Patrimonial (Não-DRE)</th>
              </tr>
            </thead>
            <tbody>
              ${areas.map(a => `
                <tr>
                  <td><strong>${esc(a.area || 'Geral')}</strong></td>
                  <td class="num">${Number(a.qtd || 0)}</td>
                  <td class="num" style="color:#137333;">${fmt(a.receita)}</td>
                  <td class="num" style="color:#c5221f;">${fmt(a.custo)}</td>
                  <td class="num" style="color:#c5221f;">${fmt(a.despesa)}</td>
                  <td class="num"><strong style="color:${Number(a.resultado || 0) >= 0 ? '#137333' : '#c5221f'};">${fmt(a.resultado)}</strong></td>
                  <td class="num">${Number(a.margem_pct || 0)}%</td>
                  <td class="num" style="color:#64748b;">${Number(a.patrimonial || 0) > 0 ? fmt(a.patrimonial) : '—'}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>`;
  }

  function buildNonDreOperationsHtml(p, deps) {
    if (!p || !(Math.abs(p.total || 0) > 0 || (p.detalhes && p.detalhes.length > 0))) return '';
    const { esc, fmt } = resolveHelpers(deps);
    return `
      <div class="panel" style="margin-top:16px;border-left:4px solid #EBB52C;background:#fffdfa;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <h3 style="margin:0;color:#010E38;">Operações Patrimoniais e Transitórias (Grupo G99 - Fora da DRE)</h3>
            ${buildDreBtn('G99,G11', 'Operações Patrimoniais e Transitórias (G99)', esc)}
          </div>
          <span style="font-size:14px;font-weight:bold;">Total: ${fmt(p.total)}</span>
        </div>
        <p class="sub" style="margin:6px 0 10px 0;">${esc(p.aviso)}</p>
        <div class="tablewrap">
          <table>
            <thead><tr><th>Código</th><th>Operação Não-DRE</th><th class="num">Qtd.</th><th class="num">Valor Movimentado</th></tr></thead>
            <tbody>
              ${(p.detalhes || []).map(x => `<tr><td><strong>${esc(x.nature_code || x.grupo || 'G99')}</strong></td><td>${esc(x.nature_name || x.nome || 'Movimentação Patrimonial')}</td><td class="num">${Number(x.qtd_lancamentos || 0)}</td><td class="num"><strong>${fmt(x.total_reais)}</strong></td></tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>`;
  }

  function buildCompleteDreHtml(res, contracts, month, officeName, deps) {
    const { esc } = resolveHelpers(deps);
    const d = res.dre;
    const p = res.operacoes_nao_dre_patrimoniais || { total: 0, status: 'Sem movimentações patrimoniais no período', detalhes: [] };
    const cac = res.indicadores_comerciais || d.cac || { despesas_comerciais_g06: 0, total_contratos: 0, cac_unitario: 0, cac_sobre_receita_pct: 0, status: 'Sem dados' };
    const cacOp = res.indicadores_cac_operacional || d.cac_operacional || { despesas_escritorio_total: 0, total_contratos: 0, cac_unitario: 0, cac_sobre_receita_pct: 0, status: 'Sem dados' };
    const s = computeCacSummary(contracts, month, cac, cacOp, d.receita_bruta);

    const printHeader = `
      <div class="print-header">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #010E38;padding-bottom:8px;margin-bottom:12px;">
          <div>
            <div style="font-size:15pt;font-weight:900;color:#010E38;letter-spacing:-0.02em;">DEMONSTRAÇÃO DO RESULTADO DO EXERCÍCIO (DRE)</div>
            <div style="font-size:9.5pt;color:#465575;margin-top:2px;">Regime de Competência &bull; Estrutura CPC 00 (R2) &bull; Provimento CFOAB nº 205/2021</div>
          </div>
          <div style="text-align:right;">
            <div style="font-size:11pt;font-weight:800;color:#010E38;">${esc(officeName || 'Escritório de Advocacia')}</div>
            <div style="font-size:9pt;color:#577082;">Competência: <strong>${esc(res.competencia)}</strong></div>
            <div style="font-size:8pt;color:#708591;">Emissão: ${new Date().toLocaleDateString('pt-BR')} às ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</div>
          </div>
        </div>
      </div>`;

    const printSignatures = `
      <div class="print-signatures">
        <div class="signature-box"><div style="font-weight:bold;color:#010E38;margin-bottom:3px;">Sócio Administrador / Diretor Financeiro</div><div style="color:#465575;font-size:8pt;">OAB / Responsabilidade Técnica</div></div>
        <div class="signature-box"><div style="font-weight:bold;color:#010E38;margin-bottom:3px;">Controladoria e Gestão Contábil</div><div style="color:#465575;font-size:8pt;">CRC / Apuração de Resultados</div></div>
      </div>`;

    return printHeader
      + buildDreStatementHtml(res, s, deps)
      + buildAreaBreakdownHtml(res.resultado_por_area, deps)
      + buildCacAccordionHtml(s, deps)
      + buildNonDreOperationsHtml(p, deps)
      + printSignatures;
  }

  return {
    computeCacSummary,
    buildDreStatementHtml,
    buildAreaBreakdownHtml,
    buildCacAccordionHtml,
    buildNonDreOperationsHtml,
    buildCompleteDreHtml
  };
}));
