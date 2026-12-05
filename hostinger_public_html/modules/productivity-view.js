(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.DRE_ProductivityView = factory();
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
    const duration = typeof d.formatHoursMinutes === 'function'
      ? d.formatHoursMinutes
      : (typeof core.formatHoursMinutes === 'function' ? core.formatHoursMinutes : (m => `${m || 0} min`));
    const cents = x => money((x || 0) / 100);
    const percent = x => x == null ? '0,0%' : Number(x).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%';
    return { esc, money, duration, cents, percent };
  }

  function buildManagementTotalsHtml(d, deps) {
    const { esc, cents, percent } = resolveHelpers(deps);
    const cur = d.comparativo?.atual || {};
    const rev = cur.receita_centavos || 0;
    const cost = (cur.custo_centavos || 0) + (cur.despesa_centavos || 0);
    const resultado = cur.resultado_centavos != null ? cur.resultado_centavos : (rev - cost);
    const marginPct = rev > 0 ? ((resultado / rev) * 100) : 0;
    const goalCents = d.meta?.receita_centavos;
    const atingPct = d.meta?.atingimento_pct;
    const diffCents = d.meta?.diferenca_centavos;

    return `
      <article class="card" style="border-left:4px solid var(--brand-gold,#EBB52C);padding:14px 16px;border-radius:10px;border:1px solid #e2e8f0;border-left-width:4px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
          <span class="label" style="font-size:12px;font-weight:700;color:#64748b;">Meta Fixada (Receita)</span>
          <span style="font-size:16px;">🎯</span>
        </div>
        <strong style="font-size:22px;color:var(--brand-navy,#010E38);font-weight:900;">${goalCents != null ? esc(cents(goalCents)) : 'Não Definida'}</strong>
        <div style="font-size:11px;color:#b45309;font-weight:600;margin-top:4px;">Planejamento estratégico mensal</div>
      </article>

      <article class="card" style="border-left:4px solid #0284c7;padding:14px 16px;border-radius:10px;border:1px solid #e2e8f0;border-left-width:4px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
          <span class="label" style="font-size:12px;font-weight:700;color:#64748b;">Receita Realizada</span>
          <span style="font-size:16px;">💰</span>
        </div>
        <strong style="font-size:22px;color:var(--brand-navy,#010E38);font-weight:900;">${esc(cents(rev))}</strong>
        <div style="font-size:11px;color:#0284c7;font-weight:600;margin-top:4px;">Honorários faturados no período</div>
      </article>

      <article class="card" style="border-left:4px solid #16a34a;padding:14px 16px;border-radius:10px;border:1px solid #e2e8f0;border-left-width:4px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
          <span class="label" style="font-size:12px;font-weight:700;color:#64748b;">% Atingimento da Meta</span>
          <span style="font-size:16px;">🚀</span>
        </div>
        <div style="display:flex;align-items:baseline;gap:8px;">
          <strong style="font-size:22px;color:${goalCents ? '#16a34a' : '#64748b'};font-weight:900;">${goalCents ? percent(atingPct) : '—'}</strong>
          ${goalCents ? `<span class="pill" style="font-size:10px;font-weight:800;background:${atingPct >= 100 ? '#dcfce7;color:#15803d' : '#fef3c7;color:#b45309'};">${atingPct >= 100 ? 'Meta Superada' : 'Em Andamento'}</span>` : '<span class="pill" style="font-size:10px;font-weight:700;background:#f1f5f9;color:#64748b;">Sem meta</span>'}
        </div>
        <div style="font-size:11px;color:${goalCents ? (diffCents >= 0 ? '#15803d' : '#b91c1c') : '#64748b'};font-weight:600;margin-top:4px;">${goalCents ? (diffCents >= 0 ? 'Superávit de +' + cents(diffCents) : 'Déficit de ' + cents(diffCents)) : 'Defina uma meta para acompanhar o atingimento'}</div>
      </article>

      <article class="card" style="border-left:4px solid #8b5cf6;padding:14px 16px;border-radius:10px;border:1px solid #e2e8f0;border-left-width:4px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
          <span class="label" style="font-size:12px;font-weight:700;color:#64748b;">Resultado Operacional</span>
          <span style="font-size:16px;">📈</span>
        </div>
        <strong style="font-size:22px;color:var(--brand-navy,#010E38);font-weight:900;">${esc(cents(resultado))}</strong>
        <div style="font-size:11px;color:#7c3aed;font-weight:600;margin-top:4px;">Margem operacional de ${percent(marginPct)}</div>
      </article>`;
  }

  function buildManagementComparisonHtml(d, month, deps) {
    const { esc, cents, percent } = resolveHelpers(deps);
    const cur = d.comparativo?.atual || {};
    const old = d.comparativo?.anterior || {};
    const varPct = d.comparativo?.variacao_receita_pct;
    return `
      <div style="background:linear-gradient(135deg,rgba(1,14,56,0.03) 0%,rgba(235,181,44,0.08) 100%);border:1px solid rgba(235,181,44,0.3);border-radius:12px;padding:14px 18px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;">
        <div style="display:flex;align-items:center;gap:12px;">
          <span style="font-size:24px;">📊</span>
          <div>
            <strong style="color:var(--brand-navy,#010E38);font-size:13.5px;display:block;">Comparativo de Performance Mês a Mês (MoM):</strong>
            <span style="font-size:12px;color:#475569;">
              Mês Atual (<strong>${esc(d.mes_selecionado || month)}</strong>): <strong>${cents(cur.receita_centavos)}</strong>
              &nbsp;·&nbsp;
              Mês Anterior (<strong>${esc(d.mes_anterior || 'Sem dados')}</strong>): <strong>${cents(old.receita_centavos)}</strong>
            </span>
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:8px;">
          ${(!d.mes_anterior || (cur.receita_centavos === 0 && old.receita_centavos === 0))
            ? `<span class="pill" style="font-size:12px;font-weight:700;background:#f1f5f9;color:#64748b;padding:6px 14px;border-radius:20px;border:1px solid #cbd5e1;">Sem comparativo anterior</span>`
            : `<span class="pill" style="font-size:12px;font-weight:800;background:${(varPct != null && varPct >= 0) ? '#dcfce7;color:#15803d' : '#fee2e2;color:#b91c1c'};padding:6px 14px;border-radius:20px;border:1px solid ${(varPct != null && varPct >= 0) ? '#bbf7d0' : '#fecaca'};">${(varPct != null && varPct >= 0) ? '▲ +' : '▼ '}${percent(varPct)} de variação de faturamento</span>`}
        </div>
      </div>`;
  }

  function buildManagementAreasHtml(d, deps) {
    const { esc, cents, percent } = resolveHelpers(deps);
    const areas = Object.entries(d.areas_selecionadas || {});
    if (!areas.length) {
      return '<div style="background:#f8fafc;padding:20px;border-radius:10px;text-align:center;color:#64748b;font-size:13px;border:1px solid #e2e8f0;">Nenhum título atribuído a especialidades neste período. Utilize o formulário abaixo para classificar contratos da banca.</div>';
    }
    const areaIcons = {
      'Trabalhista': '👷 Trabalhista', 'Cível': '🏛️ Cível', 'Tributário': '💼 Tributário',
      'Empresarial': '🏢 Empresarial', 'Previdenciário': '👵 Previdenciário', 'Família': '👨‍👩‍👧 Família',
      'Criminal': '⚖️ Criminal', 'Administrativo': '🏛️ Administrativo'
    };
    return `
      <div class="tablewrap" style="border:1px solid #e2e8f0;border-radius:10px;overflow:hidden;background:#fff;">
        <table style="width:100%;margin:0;border-collapse:collapse;">
          <thead>
            <tr style="background:#f8fafc;border-bottom:2px solid #e2e8f0;">
              <th style="padding:10px 14px;font-size:12px;color:#475569;font-weight:700;">Especialidade / Ramo</th>
              <th style="padding:10px 14px;font-size:12px;color:#475569;font-weight:700;text-align:right;">Receitas Faturadas</th>
              <th style="padding:10px 14px;font-size:12px;color:#475569;font-weight:700;text-align:right;">Custos Diretos</th>
              <th style="padding:10px 14px;font-size:12px;color:#475569;font-weight:700;text-align:right;">Despesas Alocadas</th>
              <th style="padding:10px 14px;font-size:12px;color:#475569;font-weight:700;text-align:right;">Resultado Parcial</th>
              <th style="padding:10px 14px;font-size:12px;color:#475569;font-weight:700;min-width:140px;">Margem de Contribuição</th>
              <th style="padding:10px 14px;font-size:12px;color:#475569;font-weight:700;text-align:center;">Status</th>
            </tr>
          </thead>
          <tbody>
            ${areas.map(([name, v]) => {
              const revArea = v.receita_centavos || 0;
              const resArea = v.resultado_parcial_centavos || 0;
              const mArea = revArea > 0 ? ((resArea / revArea) * 100) : 0;
              const statusBadge = mArea >= 80
                ? '<span class="pill" style="background:#dcfce7;color:#166534;font-size:10.5px;font-weight:700;">Alta Rentabilidade</span>'
                : (mArea >= 50
                  ? '<span class="pill" style="background:#e0f2fe;color:#0369a1;font-size:10.5px;font-weight:700;">Rentável</span>'
                  : '<span class="pill" style="background:#fef3c7;color:#b45309;font-size:10.5px;font-weight:700;">Atenção</span>');
              return `
                <tr style="border-bottom:1px solid #f1f5f9;">
                  <td style="padding:10px 14px;font-size:13px;font-weight:700;color:var(--brand-navy,#010E38);">${esc(areaIcons[name] || name)}</td>
                  <td style="padding:10px 14px;font-size:13px;font-weight:700;text-align:right;color:#16a34a;">${esc(cents(v.receita_centavos))}</td>
                  <td style="padding:10px 14px;font-size:12.5px;text-align:right;color:#dc2626;">${esc(cents(v.custo_centavos))}</td>
                  <td style="padding:10px 14px;font-size:12.5px;text-align:right;color:#d97706;">${esc(cents(v.despesa_centavos))}</td>
                  <td style="padding:10px 14px;font-size:13px;font-weight:800;text-align:right;color:var(--brand-navy,#010E38);">${esc(cents(v.resultado_parcial_centavos))}</td>
                  <td style="padding:10px 14px;">
                    <div style="display:flex;align-items:center;gap:8px;">
                      <div style="flex:1;height:8px;background:#e2e8f0;border-radius:4px;overflow:hidden;min-width:60px;">
                        <div style="width:${Math.max(0, Math.min(100, mArea))}%;height:100%;background:linear-gradient(90deg,var(--brand-gold,#EBB52C),#16a34a);border-radius:4px;"></div>
                      </div>
                      <strong style="font-size:12px;min-width:44px;text-align:right;color:#334155;">${percent(mArea)}</strong>
                    </div>
                  </td>
                  <td style="padding:10px 14px;text-align:center;">${statusBadge}</td>
                </tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>`;
  }

  function buildProdSummaryHtml(d, totalRev, avgMargin, deps) {
    const { esc, cents, duration } = resolveHelpers(deps);
    return `
      <article class="card" style="border-left:4px solid #0284c7;padding:14px 16px;border-radius:10px;border:1px solid #e2e8f0;border-left-width:4px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
          <span class="label" style="font-size:12px;font-weight:700;color:#64748b;">Tempo Total Alocado</span>
          <span style="font-size:16px;">⏱️</span>
        </div>
        <strong style="font-size:22px;color:var(--brand-navy,#010E38);font-weight:900;">${esc(duration(d?.totals?.minutes || 0))}</strong>
        <div style="font-size:11px;color:#0284c7;font-weight:600;margin-top:4px;">Horas e minutos apontados</div>
      </article>
      <article class="card" style="border-left:4px solid #d97706;padding:14px 16px;border-radius:10px;border:1px solid #e2e8f0;border-left-width:4px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
          <span class="label" style="font-size:12px;font-weight:700;color:#64748b;">Custo Teórico de Equipe</span>
          <span style="font-size:16px;">💰</span>
        </div>
        <strong style="font-size:22px;color:#d97706;font-weight:900;">${esc(cents(d?.totals?.cost_hours_cents || 0))}</strong>
        <div style="font-size:11px;color:#64748b;font-weight:600;margin-top:4px;">Valor-hora acumulado da equipe</div>
      </article>
      <article class="card" style="border-left:4px solid #16a34a;padding:14px 16px;border-radius:10px;border:1px solid #e2e8f0;border-left-width:4px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
          <span class="label" style="font-size:12px;font-weight:700;color:#64748b;">Receita de Honorários</span>
          <span style="font-size:16px;">💳</span>
        </div>
        <strong style="font-size:22px;color:#16a34a;font-weight:900;">${esc(cents(totalRev))}</strong>
        <div style="font-size:11px;color:#15803d;font-weight:600;margin-top:4px;">Contratos com horas e minutos no período</div>
      </article>
      <article class="card" style="border-left:4px solid var(--brand-gold,#EBB52C);padding:14px 16px;border-radius:10px;border:1px solid #e2e8f0;border-left-width:4px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
          <span class="label" style="font-size:12px;font-weight:700;color:#64748b;">Margem Média da Banca</span>
          <span style="font-size:16px;">📈</span>
        </div>
        <strong style="font-size:22px;color:var(--brand-navy,#010E38);font-weight:900;">${avgMargin !== null ? esc(avgMargin) + '%' : 'N/D'}</strong>
        <div style="font-size:11px;color:#b45309;font-weight:600;margin-top:4px;">Margem bruta de contribuição</div>
      </article>`;
  }

  function buildProdContractsTableHtml(contractsList, deps) {
    const { esc, cents, duration } = resolveHelpers(deps);
    if (!contractsList || !contractsList.length) {
      return '<p class="muted" style="padding:16px;text-align:center;">Sem horas e minutos registrados no período selecionado.</p>';
    }
    return `
      <div class="tablewrap" style="overflow-x:auto;">
        <table style="width:100%;border-collapse:collapse;font-size:13px;">
          <thead>
            <tr style="background:#f8fafc;border-bottom:2px solid #e2e8f0;text-align:left;">
              <th style="padding:10px 14px;color:var(--brand-navy,#010E38);font-weight:800;min-width:260px;">Contrato de Honorários</th>
              <th style="padding:10px 14px;color:var(--brand-navy,#010E38);font-weight:800;text-align:center;min-width:145px;white-space:nowrap;">Horas e Minutos Alocados</th>
              <th style="padding:10px 14px;color:var(--brand-navy,#010E38);font-weight:800;text-align:right;min-width:120px;white-space:nowrap;">Custo das Horas</th>
              <th style="padding:10px 14px;color:var(--brand-navy,#010E38);font-weight:800;text-align:right;min-width:130px;white-space:nowrap;">Receita Indicativa</th>
              <th style="padding:10px 14px;color:var(--brand-navy,#010E38);font-weight:800;text-align:center;min-width:110px;white-space:nowrap;">Margem Realizada</th>
              <th style="padding:10px 14px;color:var(--brand-navy,#010E38);font-weight:800;text-align:center;min-width:195px;white-space:nowrap;">Diagnóstico Operacional</th>
            </tr>
          </thead>
          <tbody>
            ${contractsList.map(x => {
              const margin = x.candidate_margin_pct;
              let marginBadge = '<span class="pill" style="background:#f1f5f9;color:#64748b;font-weight:700;">ND</span>';
              if (margin !== null && margin !== undefined && Number.isFinite(Number(margin))) {
                const mNum = Number(margin);
                if (mNum >= 50) marginBadge = `<span class="pill" style="background:#dcfce7;color:#15803d;font-weight:800;white-space:nowrap;">+${mNum}%</span>`;
                else if (mNum >= 20) marginBadge = `<span class="pill" style="background:#fef3c7;color:#b45309;font-weight:800;white-space:nowrap;">+${mNum}%</span>`;
                else marginBadge = `<span class="pill" style="background:#fee2e2;color:#b91c1c;font-weight:800;white-space:nowrap;">${mNum}%</span>`;
              }
              const alertBadge = x.possible_double_counting
                ? '<span class="diag-op-badge diag-op-warning" title="Atenção: Título de custo existente vinculado a este contrato. O custo das horas não deve ser somado à DRE para evitar duplicidade.">⚠️ Título de custo existente</span>'
                : '<span class="diag-op-badge diag-op-success" title="Operação saudável: Nenhum conflito ou duplicidade de custo direto identificado.">✓ Operação saudável</span>';
              const pros = Array.isArray(x.professionals) ? x.professionals : (Array.isArray(x.professionals?.professionals) ? x.professionals.professionals : []);
              const prosHtml = pros.length ? `
                <div class="contract-team-wrap">
                  <span class="contract-team-label" title="Profissionais com horas e minutos apontados neste contrato">Envolvidos:</span>
                  ${pros.map(p => {
                    const match = (p.name || '').match(/^([^(]+)(?:\s*\(([^)]+)\))?/);
                    const proName = match ? match[1].trim() : (p.name || 'Advogado');
                    const proRole = match && match[2] ? match[2].trim() : '';
                    return `<span class="contract-pro-pill" title="${esc(p.name)} · ${esc(duration(p.minutes))} (${esc(cents(p.cost_hours_cents))})"><span class="pro-dot"></span><span class="pro-name">${esc(proName)}</span>${proRole ? `<span class="pro-role">${esc(proRole)}</span>` : ''}<span class="pro-hours">${esc(duration(p.minutes))}</span></span>`;
                  }).join('')}
                </div>` : '<div class="contract-team-wrap"><span style="font-size:11px;color:#94a3b8;font-style:italic;">Nenhum profissional apontado</span></div>';
              return `
                <tr style="border-bottom:1px solid rgba(148,163,184,0.15);">
                  <td style="padding:12px;vertical-align:top;"><div style="display:flex;align-items:flex-start;gap:8px;"><span style="font-size:16px;margin-top:2px;flex-shrink:0;">📄</span><div style="min-width:0;flex:1;"><div class="prod-contract-title" style="font-weight:700;">${esc(x.label)}</div><span style="font-size:11px;color:#94a3b8;font-weight:500;">Contrato Fixo Mensal</span>${prosHtml}</div></div></td>
                  <td style="padding:12px;text-align:center;vertical-align:middle;white-space:nowrap;"><span class="pill" style="background:#e0f2fe;color:#0369a1;font-weight:700;font-size:12px;">${esc(duration(x.minutes))}</span></td>
                  <td style="padding:12px;text-align:right;font-weight:700;color:#d97706;vertical-align:middle;white-space:nowrap;">${esc(cents(x.cost_hours_cents))}</td>
                  <td style="padding:12px;text-align:right;font-weight:800;vertical-align:middle;white-space:nowrap;" class="prod-contract-title">${esc(cents(x.revenue_titles_cents))}</td>
                  <td style="padding:12px;text-align:center;vertical-align:middle;white-space:nowrap;">${marginBadge}</td>
                  <td style="padding:12px 14px;text-align:center;vertical-align:middle;white-space:nowrap;">${alertBadge}</td>
                </tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>`;
  }

  function buildProdProfessionalsGridHtml(pros, d, mval, deps) {
    const { esc, cents, duration } = resolveHelpers(deps);
    const proHoursMap = new Map();
    (d.professionals || []).forEach(dp => proHoursMap.set(dp.professional_id, dp));

    const allProsRoster = (Array.isArray(pros) ? pros : (Array.isArray(pros?.professionals) ? pros.professionals : [])).map(p => {
      const logged = proHoursMap.get(p.id);
      return {
        professional_id: p.id, name: p.name, hourly_cost_cents: p.hourly_cost_cents,
        minutes: logged ? logged.minutes : 0,
        cost_hours_cents: logged ? logged.cost_hours_cents : 0,
        contracts: logged ? logged.contracts : []
      };
    });

    if (!allProsRoster.length) {
      return '<p class="muted" style="padding:16px;text-align:center;">Nenhum profissional cadastrado na banca ainda.</p>';
    }

    return `
      <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(300px, 1fr));gap:14px;">
        ${allProsRoster.map(p => {
          const pct = d.totals?.minutes > 0 ? ((p.minutes / d.totals.minutes) * 100).toFixed(0) : 0;
          const proContracts = p.contracts || [];
          const hasHours = p.minutes > 0;
          return `
            <div class="prod-pro-card" style="border:1px solid #e2e8f0;border-radius:10px;padding:14px;background:#fff;display:flex;flex-direction:column;justify-content:space-between;box-shadow:0 1px 3px rgba(0,0,0,0.05);">
              <div>
                <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;margin-bottom:8px;">
                  <div style="display:flex;align-items:center;gap:8px;">
                    <span style="display:inline-flex;align-items:center;justify-content:center;width:34px;height:34px;background:rgba(235,181,44,0.15);border-radius:10px;font-size:16px;">⚖️</span>
                    <div>
                      <strong class="prod-pro-title" style="font-size:13.5px;line-height:1.2;color:var(--brand-navy,#010E38);display:block;">${esc(p.name)}</strong>
                      <span style="font-size:11px;color:#64748b;font-weight:600;">Custo-hora: <strong style="color:#d97706;">${esc(cents(p.hourly_cost_cents))}/h</strong></span>
                    </div>
                  </div>
                  ${hasHours ? `<span class="pill" style="font-size:10.5px;background:#fef3c7;color:#92400e;font-weight:700;">${pct}% das horas</span>` : '<span class="pill" style="font-size:10.5px;background:#f1f5f9;color:#64748b;font-weight:600;">Sem horas no mês</span>'}
                </div>
                ${hasHours ? `
                  <div style="margin:10px 0 6px;height:6px;background:rgba(148,163,184,0.2);border-radius:3px;overflow:hidden;"><div style="height:100%;width:${pct}%;background:var(--brand-gold,#EBB52C);border-radius:3px;"></div></div>
                  <div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px;font-size:12px;">
                    <span style="color:#64748b;">Tempo no mês: <strong class="prod-pro-title" style="color:#010E38;">${esc(duration(p.minutes))}</strong></span>
                    <span style="color:#64748b;">Custo: <strong style="color:#d97706;">${esc(cents(p.cost_hours_cents))}</strong></span>
                  </div>` : `<div style="margin:8px 0;font-size:11.5px;color:#94a3b8;font-style:italic;">Nenhuma hora apontada na competência ${mval ? `${mval.split('-')[1]}/${mval.split('-')[0]}` : 'ativa'}.</div>`}
              </div>
              <div style="display:flex;justify-content:space-between;align-items:center;margin-top:12px;padding-top:10px;border-top:1px solid #f1f5f9;gap:6px;">
                ${hasHours ? `<button type="button" class="btn secondary btn-view-contracts" data-pro-id="${esc(p.professional_id)}" style="padding:4px 9px;font-size:11.5px;min-height:28px;border-radius:6px;color:#0284c7;border-color:#bae6fd;background:#f0f9ff;font-weight:700;cursor:pointer;" title="Ver contratos alocados">📁 ${proContracts.length} contrato(s) ↗</button>` : '<span style="font-size:11px;color:#94a3b8;font-weight:600;">Equipe Ativa</span>'}
                <div style="display:flex;gap:6px;">
                  <button type="button" class="btn secondary btn-edit-pro" data-pro-id="${esc(p.professional_id)}" data-pro-name="${esc(p.name)}" data-pro-cost="${(p.hourly_cost_cents / 100).toFixed(2)}" style="padding:4px 10px;font-size:11.5px;min-height:28px;border-radius:6px;font-weight:700;color:var(--brand-navy,#010E38);cursor:pointer;" title="Editar nome e custo-hora deste profissional">✏️ Editar</button>
                  <button type="button" class="btn secondary btn-delete-pro" data-pro-id="${esc(p.professional_id)}" data-pro-name="${esc(p.name)}" style="padding:4px 9px;font-size:11.5px;min-height:28px;border-radius:6px;color:#dc2626;border-color:#fca5a5;cursor:pointer;" title="Excluir profissional da banca">🗑️</button>
                </div>
              </div>
            </div>`;
        }).join('')}
      </div>`;
  }

  return {
    buildManagementTotalsHtml,
    buildManagementComparisonHtml,
    buildManagementAreasHtml,
    buildProdSummaryHtml,
    buildProdContractsTableHtml,
    buildProdProfessionalsGridHtml
  };
}));
