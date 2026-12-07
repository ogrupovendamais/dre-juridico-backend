(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.DRE_EntriesView = factory();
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
    return { esc, money };
  }

  function buildSummaryCardsHtml(t, selMonth, deps) {
    const { money } = resolveHelpers(deps);
    const cards = [
      ['Receitas', t.receita, selMonth ? 'Registradas no mês' : 'Valores registrados'],
      ['Custos diretos', t.custo, selMonth ? 'Custos do mês' : 'Custos informados'],
      ['Despesas', t.despesa, selMonth ? 'Despesas do mês' : 'Despesas operacionais'],
      ['Resultado Líquido', t.resultado, selMonth ? 'Resultado do mês' : 'Resultado simplificado'],
      ['Patrimônio', t.patrimonial, selMonth ? 'Movimentações do mês' : 'Movimentações Não-DRE']
    ];
    return cards.map(([l, v, m], i) => `<article class="card"><div class="label">${l}</div><strong class="${i === 3 ? (v >= 0 ? 'positive' : 'negative') : ''}">${money(v)}</strong><div class="meta">${m}</div></article>`).join('');
  }

  function buildRunwayCardHtml(entriesList, t, selMonth, deps) {
    const { money } = resolveHelpers(deps);
    if (!entriesList || entriesList.length === 0) {
      return `
        <div style="display:flex;align-items:center;gap:12px;">
          <span style="display:inline-flex;align-items:center;justify-content:center;width:42px;height:42px;background:#f8fafc;border-radius:10px;color:#64748b;border:1px solid #e2e8f0;flex-shrink:0;">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
          </span>
          <div>
            <div style="display:flex;align-items:center;gap:8px;">
              <strong style="font-size:15px;color:var(--brand-navy,#010E38);">Previsibilidade de Caixa & Sobrevivência (Runway)</strong>
              <span class="pill" style="font-size:10px;font-weight:800;background:#f1f5f9;color:#64748b;">Base Limpa</span>
            </div>
            <p style="margin:4px 0 0 0;font-size:12.5px;color:#64748b;">
              Nenhum lançamento no período. Ao registrar receitas e despesas, o sistema projetará a autonomia da banca em tempo real.
            </p>
          </div>
        </div>
        <div class="runway-stat-box" style="text-align:right;border-radius:10px;padding:8px 18px;min-width:170px;background:#f8fafc;">
          <div style="font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase;">Autonomia Estimada</div>
          <div style="font-size:16px;font-weight:800;color:#64748b;">Base Pronta</div>
          <div style="font-size:10px;color:#94a3b8;">Aguardando primeiro lançamento</div>
        </div>`;
    }

    const totalSaidas = t.custo + t.despesa;
    const saldoCaixaOperacional = t.receita - totalSaidas;
    const burnRateMensal = selMonth ? totalSaidas : (entriesList.length ? totalSaidas / Math.max(1, new Set(entriesList.map(e => (e.data || '').slice(0, 7))).size) : 0);
    const runwayMeses = (burnRateMensal > 0 && saldoCaixaOperacional > 0) ? (saldoCaixaOperacional / burnRateMensal).toFixed(1) : (burnRateMensal > 0 ? '0.0' : '∞');

    return `
      <div style="display:flex;align-items:center;gap:12px;">
        <span style="display:inline-flex;align-items:center;justify-content:center;width:42px;height:42px;background:#fef3c7;color:#d97706;border:1px solid #fde68a;border-radius:10px;box-shadow:0 2px 4px rgba(217,119,6,0.12);flex-shrink:0;">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
        </span>
        <div>
          <div style="display:flex;align-items:center;gap:8px;">
            <strong style="font-size:15px;color:var(--brand-navy,#010E38);">Previsibilidade de Caixa & Sobrevivência (Runway)</strong>
            <span class="pill pill-success" style="font-size:10px;font-weight:800;text-transform:uppercase;">Inteligência Financeira</span>
          </div>
          <p style="margin:4px 0 0 0;font-size:12.5px;color:#475569;">
            Burn Rate Operacional Médio: <strong style="color:#b91c1c;">${money(burnRateMensal)}/mês</strong> · Saldo Acumulado: <strong style="color:${saldoCaixaOperacional >= 0 ? '#16a34a' : '#b91c1c'};">${money(saldoCaixaOperacional)}</strong>
          </p>
        </div>
      </div>
      <div class="runway-stat-box" style="text-align:right;border-radius:10px;padding:8px 18px;min-width:170px;">
        <div style="font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase;">Autonomia Estimada</div>
        <div style="font-size:22px;font-weight:900;color:${Number(runwayMeses) > 3 || runwayMeses === '∞' ? '#16a34a' : '#ea580c'};">
          ${runwayMeses === '∞' ? 'Sustentável' : runwayMeses + ' Meses'}
        </div>
        <div style="font-size:10px;color:#94a3b8;">${runwayMeses === '∞' ? 'Caixa com superávit' : 'Com a estrutura atual'}</div>
      </div>`;
  }

  function buildBarsHtml(t, deps) {
    const { money } = resolveHelpers(deps);
    const max = Math.max(t.receita, t.custo, t.despesa, t.patrimonial, 1);
    if (t.receita === 0 && t.custo === 0 && t.despesa === 0 && t.patrimonial === 0) {
      return `
        <div style="text-align:center;padding:26px 16px;background:#f8fafc;border:1px dashed #cbd5e1;border-radius:12px;margin:8px 0;">
          <span style="font-size:26px;display:block;margin-bottom:6px;">📊</span>
          <strong style="color:var(--brand-navy,#010E38);font-size:13.5px;display:block;margin-bottom:4px;">Nenhum lançamento registrado no período</strong>
          <p style="margin:0 0 12px 0;font-size:12px;color:#64748b;line-height:1.4;">Sua base contábil está limpa. Comece adicionando receitas de honorários ou despesas operacionais.</p>
          <button type="button" class="btn" data-goto="lancamentos" style="padding:7px 16px;font-size:12px;display:inline-flex;align-items:center;gap:6px;">
            <span>+</span> Novo Lançamento
          </button>
        </div>`;
    }
    return [['Receitas', t.receita, ''], ['Custos diretos', t.custo, 'orange'], ['Despesas', t.despesa, 'red'], ['Patrimônio', t.patrimonial, 'purple']]
      .map(([l, v, c]) => `<div class="barline"><span>${l}</span><div class="track"><div class="fill ${c}" style="width:${Math.max(0, v / max * 100)}%"></div></div><strong style="text-align:right">${money(v)}</strong></div>`)
      .join('');
  }

  function buildHighlightsHtml(entriesList, t, selMonth, deps) {
    const { esc, money } = resolveHelpers(deps);
    const filteredList = selMonth ? (entriesList || []).filter(e => e.data && e.data.startsWith(selMonth)) : (entriesList || []);
    const areaMap = {};
    filteredList.forEach(e => {
      const area = e.area || 'Geral / Outros';
      if (!areaMap[area]) areaMap[area] = { receita: 0, custo: 0, despesa: 0 };
      if (e.tipo === 'receita') areaMap[area].receita += Number(e.valor);
      else if (e.tipo === 'custo') areaMap[area].custo += Number(e.valor);
      else if (e.tipo === 'despesa') areaMap[area].despesa += Number(e.valor);
    });
    const areasList = Object.entries(areaMap).map(([area, vals]) => {
      const resultado = vals.receita - vals.custo - vals.despesa;
      const margem = vals.receita ? (resultado / vals.receita) * 100 : (resultado < 0 ? -100 : 0);
      return { area, ...vals, resultado, margem };
    }).sort((a, b) => b.resultado - a.resultado);

    return `
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(125px,1fr));gap:8px;margin-bottom:12px;">
        <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:8px 10px;">
          <div style="font-size:10.5px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:.02em;">Resultado Operacional</div>
          <strong style="display:block;margin-top:3px;font-size:15px;color:${t.resultado >= 0 ? '#16a34a' : '#b91c1c'};font-weight:800;">${money(t.resultado)}</strong>
        </div>
        <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:8px 10px;">
          <div style="font-size:10.5px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:.02em;">Margem Líquida</div>
          <strong style="display:block;margin-top:3px;font-size:15px;color:var(--brand-navy,#010E38);font-weight:800;">${t.margem === null ? 'N/D' : t.margem.toFixed(1).replace('.', ',') + '%'}</strong>
        </div>
        <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:8px 10px;">
          <div style="font-size:10.5px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:.02em;">Patrimônio (Não-DRE)</div>
          <strong style="display:block;margin-top:3px;font-size:15px;color:#475569;font-weight:800;">${money(t.patrimonial)}</strong>
        </div>
        <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:8px 10px;">
          <div style="font-size:10.5px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:.02em;">Lançamentos</div>
          <strong style="display:block;margin-top:3px;font-size:15px;color:var(--brand-navy,#010E38);font-weight:800;">${t.count}</strong>
        </div>
      </div>
      <div style="margin-top:6px;border-top:1px solid #e2e8f0;padding-top:10px;">
        <div style="font-size:12px;font-weight:800;color:var(--brand-navy,#010E38);margin-bottom:8px;display:flex;justify-content:space-between;">
          <span>🎯 Lucratividade por Ramo / Área</span>
          <span>Margem</span>
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:8px;max-height:190px;overflow-y:auto;">
          ${areasList.length ? areasList.map(a => `
            <div class="area-profit-item" style="display:flex;justify-content:space-between;align-items:center;border:1px solid #e2e8f0;background:#fff;border-radius:8px;padding:7px 10px;font-size:12px;">
              <div>
                <strong style="color:var(--brand-navy);">${esc(a.area)}</strong>
                <div style="font-size:10.5px;color:#64748b;">Rec: ${money(a.receita)} · Custo: ${money(a.custo + a.despesa)}</div>
              </div>
              <div style="text-align:right;">
                <strong style="color:${a.resultado >= 0 ? '#16a34a' : '#b91c1c'};">${money(a.resultado)}</strong>
                <div style="font-size:10.5px;font-weight:700;color:${a.margem >= 30 ? '#16a34a' : (a.margem >= 0 ? '#d97706' : '#b91c1c')};">${a.margem.toFixed(0)}%</div>
              </div>
            </div>
          `).join('') : '<p class="muted" style="font-size:11px;">Sem dados de área registrados.</p>'}
        </div>
      </div>
      <div class="hint" style="margin-top:10px;">Demonstrativo gerencial científico calibrado com regras OAB e CPC 00.</div>`;
  }

  function buildEntriesTableRowsHtml(entriesList, canWriteFlag, deps) {
    const { esc, money } = resolveHelpers(deps);
    if (!entriesList || !entriesList.length) {
      return '<tr><td colspan="6" class="empty">Nenhum lançamento neste escritório.</td></tr>';
    }
    const labels = { receita: 'Receita', custo: 'Custo', despesa: 'Despesa', patrimonial: 'Patrimonial (Não-DRE)' };
    return entriesList.slice().sort((a, b) => (b.data || '').localeCompare(a.data || '')).map(e =>
      `<tr data-record-id="${esc(e.id)}"><td>${esc((e.data || '').split('-').reverse().join('/'))}</td><td>${esc(e.descricao)}</td><td>${esc(e.area)}</td><td><span class="${e.tipo === 'patrimonial' ? 'pill-custom' : ''}">${labels[e.tipo] || esc(e.tipo)}</span></td><td class="num">${money(e.valor)}</td><td class="desktop-only">${canWriteFlag ? `<div style="display:flex;gap:6px;align-items:center;"><button type="button" class="btn-action edit" data-edit-entry="${esc(e.id)}" title="Editar lançamento" aria-label="Editar lançamento ${esc(e.descricao)}"><span>✏️</span> Editar</button><button type="button" class="btn-action delete" data-delete="${esc(e.id)}" title="Excluir lançamento" aria-label="Excluir lançamento ${esc(e.descricao)}"><span>🗑️</span> Excluir</button></div>` : ''}</td></tr>`
    ).join('');
  }

  function buildDreSimplifiedRowsHtml(t, deps) {
    const { money } = resolveHelpers(deps);
    return [
      ['Receita de honorários', t.receita],
      ['(-) Custos diretos', -t.custo],
      ['(=) Resultado bruto simplificado', t.receita - t.custo],
      ['(-) Despesas operacionais', -t.despesa],
      ['(=) Resultado gerencial simplificado', t.resultado],
      ['(i) Movimentações Patrimoniais (Não-DRE)', t.patrimonial]
    ].map(([k, v], i) => `<tr ${i === 4 ? 'style="font-weight:800;background:#f0f6f8"' : (i === 5 ? 'style="font-style:italic;color:#475569;background:#f8fafc"' : '')}><td>${k}</td><td class="num">${money(v)}</td></tr>`).join('');
  }

  function buildDiagnosticsHtml(t) {
    return `<p>Margem: <strong>${t.margem === null ? 'Não disponível' : t.margem.toFixed(1).replace('.', ',') + '%'}</strong></p><p>Custos / receita: <strong>${t.receita ? (t.custo / t.receita * 100).toFixed(1).replace('.', ',') + '%' : 'Não disponível'}</strong></p><p>Despesas / receita: <strong>${t.receita ? (t.despesa / t.receita * 100).toFixed(1).replace('.', ',') + '%' : 'Não disponível'}</strong></p><p>Não inclui contas a receber, tributos, repasses nem conciliação.</p>`;
  }

  return {
    buildSummaryCardsHtml,
    buildRunwayCardHtml,
    buildBarsHtml,
    buildHighlightsHtml,
    buildEntriesTableRowsHtml,
    buildDreSimplifiedRowsHtml,
    buildDiagnosticsHtml
  };
}));
