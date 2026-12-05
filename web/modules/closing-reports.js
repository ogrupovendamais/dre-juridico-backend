(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.DRE_ClosingReports = factory();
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

  function buildKpiCardsHtml(kpis, themeColor) {
    return (kpis || []).map(k => `
    <div style="background:#ffffff;border:1px solid #e2e8f0;border-top:3.5px solid ${k.color || themeColor || '#010E38'};border-radius:10px;padding:14px 16px;box-shadow:0 2px 6px rgba(1,14,56,0.04);">
      <span style="display:block;font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:0.04em;margin-bottom:4px;">${k.label}</span>
      <div style="font-size:20px;font-weight:800;color:#010E38;line-height:1.2;">${k.value}</div>
      ${k.sub ? `<span style="display:block;font-size:11.5px;color:#475569;margin-top:4px;">${k.sub}</span>` : ''}
    </div>
  `).join('');
  }

  function buildReportSectionsHtml(sections) {
    return (sections || []).map(s => `
    <section style="margin-bottom:26px;">
      <div style="display:flex;align-items:center;justify-content:space-between;border-bottom:2px solid #010E38;padding-bottom:8px;margin-bottom:14px;">
        <h3 style="margin:0;font-size:15px;font-weight:800;color:#010E38;display:flex;align-items:center;gap:8px;">
          <span>${s.title}</span>
        </h3>
        ${s.badge ? `<span style="font-size:10.5px;font-weight:700;background:rgba(1,14,56,0.06);color:#010E38;padding:3px 8px;border-radius:6px;">${s.badge}</span>` : ''}
      </div>
      <div>${s.contentHtml}</div>
    </section>
  `).join('');
  }

  function buildClosingDocumentHtml(config, deps) {
    const { esc } = resolveHelpers(deps);
    const { title, badge, themeColor, closing, kpis, sections, conclusion } = config;
    const kpisHtml = buildKpiCardsHtml(kpis, themeColor);
    const sectionsHtml = buildReportSectionsHtml(sections);

    return `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${esc(title)} — ${esc(closing.officeName)} — Fechamento ${esc(closing.formattedClosingDate)}</title>
  <style>
    body { background: #f1f4f9; color: #010E38; font-family: 'Montserrat', Inter, system-ui, -apple-system, sans-serif; margin: 0; padding: 24px 16px; -webkit-font-smoothing: antialiased; }
    .report-actions { max-width: 980px; margin: 0 auto 16px auto; display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; }
    .btn-action { background: #010E38; color: #ffffff; border: 1px solid rgba(235,181,44,0.5); border-radius: 8px; padding: 10px 20px; font-size: 13px; font-weight: 700; cursor: pointer; display: inline-flex; align-items: center; gap: 8px; transition: all 0.2s ease; }
    .btn-action:hover { background: #0b1c54; border-color: #EBB52C; transform: translateY(-1px); }
    .btn-secondary { background: #ffffff; color: #010E38; border: 1px solid #cbd5e1; }
    .btn-secondary:hover { background: #f8fafc; border-color: #94a3b8; }
    .report-sheet { max-width: 980px; margin: 0 auto; background: #ffffff; border-radius: 14px; box-shadow: 0 10px 30px rgba(1, 14, 56, 0.08); border: 1px solid #e2e8f0; padding: 36px 42px; box-sizing: border-box; }
    .report-header { border-bottom: 3px solid #010E38; padding-bottom: 20px; margin-bottom: 24px; display: flex; justify-content: space-between; align-items: flex-start; gap: 20px; }
    .report-badge { display: inline-block; background: rgba(235, 181, 44, 0.18); color: #b45309; border: 1px solid rgba(235, 181, 44, 0.4); padding: 4px 10px; border-radius: 6px; font-size: 11px; font-weight: 800; letter-spacing: 0.05em; text-transform: uppercase; margin-bottom: 8px; }
    .report-table { width: 100%; border-collapse: collapse; font-size: 12.5px; margin-top: 8px; }
    .report-table th { background: #010E38; color: #ffffff; text-align: left; padding: 9px 12px; font-weight: 700; font-size: 11.5px; letter-spacing: 0.03em; text-transform: uppercase; }
    .report-table td { padding: 9px 12px; border-bottom: 1px solid #e2e8f0; color: #1e293b; }
    .report-table tr:nth-child(even) td { background: #f8fafc; }
    .report-table tfoot td { background: #f1f5f9; font-weight: 800; color: #010E38; border-top: 2px solid #010E38; }
    .cutoff-badge { display: inline-block; background: ${closing.isCustomCutoff ? 'rgba(217, 119, 6, 0.12)' : 'rgba(16, 185, 129, 0.12)'}; color: ${closing.isCustomCutoff ? '#92400e' : '#065f46'}; border: 1px solid ${closing.isCustomCutoff ? 'rgba(217, 119, 6, 0.3)' : 'rgba(16, 185, 129, 0.3)'}; padding: 3px 8px; border-radius: 6px; font-size: 11px; font-weight: 700; }
    @media print {
      body { background: #ffffff !important; padding: 0 !important; }
      .report-actions { display: none !important; }
      .report-sheet { box-shadow: none !important; border: none !important; padding: 15mm !important; max-width: 100% !important; }
      .report-table th { background: #010E38 !important; color: #ffffff !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    }
  </style>
</head>
<body>
  <div class="report-actions">
    <div style="font-size:13px;font-weight:700;color:#64748b;">
      Demonstrativo de Fechamento Formal &bull; <span class="cutoff-badge">${closing.isCustomCutoff ? 'Data de Corte Customizada' : 'Último Dia do Mês'}</span>
    </div>
    <div style="display:flex;gap:8px;">
      <button class="btn-action btn-secondary" onclick="window.close();">✕ Fechar</button>
      <button class="btn-action" onclick="window.print();">🖨️ Imprimir / Salvar PDF</button>
    </div>
  </div>
  <div class="report-sheet">
    <header class="report-header">
      <div>
        <span class="report-badge">${esc(badge || 'Fechamento Oficial')}</span>
        <h1 style="margin:0 0 6px 0;font-size:22px;font-weight:800;color:#010E38;line-height:1.25;">${esc(title)}</h1>
        <div style="font-size:13px;color:#475569;font-weight:600;">
          <span>${esc(closing.officeName)}</span> &bull;
          <span>Competência: <strong>${esc(closing.competenceLabel)}</strong></span> &bull;
          <span>Data de Corte: <strong>${esc(closing.formattedClosingDate)}</strong></span>
        </div>
      </div>
      <div style="text-align:right;font-size:11.5px;color:#64748b;line-height:1.45;">
        <div><strong>Posição de Fechamento:</strong></div>
        <div style="font-size:15px;font-weight:800;color:#010E38;">${esc(closing.formattedClosingDate)}</div>
        <div style="margin-top:4px;">Emitido em: ${esc(closing.generationTimestamp)}</div>
      </div>
    </header>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px;margin-bottom:26px;">
      ${kpisHtml}
    </div>
    ${sectionsHtml}
    ${conclusion ? `
      <div style="background:#f8fafc;border-left:4px solid #EBB52C;border-radius:8px;padding:16px 20px;margin-top:28px;font-size:12.5px;color:#334155;line-height:1.6;">
        <h4 style="margin:0 0 6px 0;font-size:13px;font-weight:800;color:#010E38;text-transform:uppercase;letter-spacing:0.04em;">Conclusão & Diretrizes do Fechamento</h4>
        ${conclusion}
      </div>
    ` : ''}
    <footer style="margin-top:42px;padding-top:20px;border-top:1px solid #e2e8f0;display:flex;justify-content:space-between;align-items:flex-end;font-size:11px;color:#94a3b8;">
      <div>
        <strong>DRE Jurídico Scientist</strong> &bull; Sistema de Inteligência Financeira e Contábil para Advocacia<br>
        Relatório formal emitido com base nos lançamentos registrados até ${esc(closing.formattedClosingDate)}.
      </div>
      <div style="text-align:right;min-width:200px;">
        <div style="border-top:1px solid #475569;padding-top:6px;font-weight:700;color:#010E38;">Diretoria / Controladoria Jurídica</div>
        <div>${esc(closing.officeName)}</div>
      </div>
    </footer>
  </div>
</body>
</html>`;
  }

  function buildHealthReportConfig(rawData, closing, deps) {
    const { esc, money } = resolveHelpers(deps);
    const raw = rawData || {};
    const atendimentos = Number(raw.atendimentos ?? raw.leads ?? 0);
    const contratos = Number(raw.contratos_fechados ?? raw.contracts ?? 0);
    const ticketMedio = Number(raw.ticket_medio ?? 0);
    const pipeline = Number(raw.valor_pipeline ?? 0);
    const cicloDias = Number(raw.tempo_medio_fechamento_dias ?? raw.sla ?? 0);
    const convRate = atendimentos > 0 ? ((contratos / atendimentos) * 100).toFixed(1) + '%' : '0.0%';
    const revEsperada = contratos * ticketMedio;

    const kpis = [
      { label: 'Data de Corte', value: closing.formattedClosingDate, sub: closing.isCustomCutoff ? 'Corte Definido' : 'Último Dia do Mês', color: '#EBB52C' },
      { label: 'Atendimentos Totais', value: atendimentos.toLocaleString('pt-BR'), sub: `Acumulado ${closing.competenceLabel}`, color: '#0284c7' },
      { label: 'Contratos Fechados', value: contratos.toLocaleString('pt-BR'), sub: `Conversão: ${convRate}`, color: '#10b981' },
      { label: 'Ticket Médio', value: money(ticketMedio), sub: 'Por contrato fechado', color: '#d97706' },
      { label: 'Receita Contratada', value: money(revEsperada), sub: 'Valor acumulado no mês', color: '#010E38' }
    ];

    const srcObj = raw.sources || {};
    const origens = Array.isArray(raw.origens_leads) ? raw.origens_leads : [
      { origem: 'Anúncios Online', qtd: Number(srcObj.ads || 0) },
      { origem: 'Orgânico / Conteúdo', qtd: Number(srcObj.organic || 0) },
      { origem: 'Indicações / Parceiros', qtd: Number(srcObj.referral || 0) },
      { origem: 'Balcão / Outros', qtd: Number(srcObj.other || 0) }
    ];

    const origensTableHtml = `
      <table class="report-table">
        <thead><tr><th>Canal de Captação / Origem</th><th style="text-align:right;">Atendimentos</th><th style="text-align:right;">Participação (%)</th></tr></thead>
        <tbody>
          ${origens.map(o => {
            const part = atendimentos > 0 ? ((o.qtd / atendimentos) * 100).toFixed(1) + '%' : '0.0%';
            return `<tr><td>${esc(o.origem || o.canal || 'Geral')}</td><td style="text-align:right;">${Number(o.qtd || 0).toLocaleString('pt-BR')}</td><td style="text-align:right;">${part}</td></tr>`;
          }).join('')}
        </tbody>
        <tfoot><tr><td>TOTAL CONSOLIDADO</td><td style="text-align:right;">${atendimentos.toLocaleString('pt-BR')}</td><td style="text-align:right;">100,0%</td></tr></tfoot>
      </table>`;

    return {
      type: 'Saude_Funil',
      title: 'Demonstrativo de Fechamento Comercial & Funil de Conversão',
      badge: 'Comercial & Captação',
      themeColor: '#0284c7',
      closing,
      kpis,
      sections: [{ title: 'Distribuição de Origem dos Atendimentos', badge: `${origens.length} Canais`, contentHtml: origensTableHtml }],
      conclusion: `<p style="margin:0 0 6px 0;"><strong>Diagnóstico de Conversão:</strong> A banca encerrou o período em <strong>${esc(closing.formattedClosingDate)}</strong> com taxa de conversão em <strong>${convRate}</strong> e tempo médio de ciclo de <strong>${cicloDias} dias</strong>.</p><p style="margin:0;"><strong>Diretriz de Fechamento:</strong> Manter follow-up imediato sobre o pipeline ativo de <strong>${money(pipeline)}</strong> para garantir a sustentabilidade das receitas da próxima competência.</p>`
    };
  }

  function buildHoursReportConfig(prodData, closing, targetClosingDate, deps) {
    const { esc, money } = resolveHelpers(deps);
    const data = prodData || {};
    let logs = Array.isArray(data.logs) ? data.logs : (Array.isArray(data) ? data : []);
    if (targetClosingDate) logs = logs.filter(l => !l.date || l.date <= targetClosingDate);

    let totalHoras = 0; let totalCusto = 0; let faturaveis = 0;
    const profMap = {};

    if (logs.length > 0) {
      logs.forEach(l => {
        const h = Number(l.hours || l.horas || (l.minutes ? l.minutes / 60 : 0));
        const c = Number(l.cost || l.custo || (l.cost_cents ? l.cost_cents / 100 : 0));
        totalHoras += h; totalCusto += c;
        if (l.billable || l.faturavel) faturaveis += h;
        const prof = l.lawyer || l.profissional || l.professional_name || 'Equipe Geral';
        if (!profMap[prof]) profMap[prof] = { horas: 0, custo: 0, logs: 0 };
        profMap[prof].horas += h; profMap[prof].custo += c; profMap[prof].logs += 1;
      });
    } else if (Array.isArray(data.professionals)) {
      data.professionals.forEach(p => {
        const h = Number(p.hours ?? ((p.minutes || 0) / 60));
        const c = Number(p.cost ?? ((p.cost_cents || 0) / 100));
        totalHoras += h; totalCusto += c; faturaveis += h;
        profMap[p.name || 'Equipe Geral'] = { horas: h, custo: c, logs: Number(p.entries_count || 0) };
      });
    }

    const custoMedioHora = totalHoras > 0 ? (totalCusto / totalHoras) : 0;
    const taxaFaturavel = totalHoras > 0 ? ((faturaveis / totalHoras) * 100).toFixed(1) + '%' : '0.0%';
    const totalCount = logs.length || data?.totals?.entries_count || 0;

    const kpis = [
      { label: 'Data de Corte', value: closing.formattedClosingDate, sub: closing.isCustomCutoff ? 'Corte Definido' : 'Último Dia do Mês', color: '#EBB52C' },
      { label: 'Total de Horas', value: `${totalHoras.toFixed(1)}h`, sub: `Até ${closing.formattedClosingDate}`, color: '#010E38' },
      { label: 'Aproveitamento Faturável', value: taxaFaturavel, sub: `${faturaveis.toFixed(1)}h faturáveis`, color: '#10b981' },
      { label: 'Custo Total da Equipe', value: money(totalCusto), sub: `Custo Médio: ${money(custoMedioHora)}/h`, color: '#e11d48' },
      { label: 'Registros Auditados', value: totalCount.toLocaleString('pt-BR'), sub: 'Apontamentos computados', color: '#0284c7' }
    ];

    const profs = Object.entries(profMap).map(([nome, d]) => ({
      nome, horas: d.horas, custo: d.custo, logs: d.logs, custoHora: d.horas > 0 ? (d.custo / d.horas) : 0
    })).sort((a, b) => b.horas - a.horas);

    const profTableHtml = profs.length > 0 ? `
      <table class="report-table">
        <thead><tr><th>Profissional / Advogado</th><th style="text-align:right;">Apontamentos</th><th style="text-align:right;">Horas Dedicadas</th><th style="text-align:right;">Custo Direto</th><th style="text-align:right;">Custo Médio/Hora</th></tr></thead>
        <tbody>
          ${profs.map(p => `<tr><td><strong>${esc(p.nome)}</strong></td><td style="text-align:right;">${p.logs}</td><td style="text-align:right;">${p.horas.toFixed(1)}h</td><td style="text-align:right;">${money(p.custo)}</td><td style="text-align:right;">${money(p.custoHora)}</td></tr>`).join('')}
        </tbody>
        <tfoot><tr><td>TOTAL GERAL DA BANCA</td><td style="text-align:right;">${totalCount}</td><td style="text-align:right;">${totalHoras.toFixed(1)}h</td><td style="text-align:right;">${money(totalCusto)}</td><td style="text-align:right;">${money(custoMedioHora)}</td></tr></tfoot>
      </table>` : '<p style="color:#64748b;padding:12px;text-align:center;">Nenhum apontamento de horas registrado no período.</p>';

    return {
      type: 'Horas_Produtividade',
      title: 'Demonstrativo de Fechamento de Produtividade & Custo da Equipe',
      badge: 'Produção & Equipe Jurídica',
      themeColor: '#010E38',
      closing,
      kpis,
      sections: [{ title: 'Absorção de Horas e Custo por Profissional', badge: `${profs.length} Profissionais`, contentHtml: profTableHtml }],
      conclusion: `<p style="margin:0 0 6px 0;"><strong>Conclusão Operacional:</strong> No fechamento consolidado em <strong>${esc(closing.formattedClosingDate)}</strong>, a banca absorveu <strong>${totalHoras.toFixed(1)}h</strong> de trabalho técnico com custo de <strong>${money(totalCusto)}</strong>.</p><p style="margin:0;"><strong>Diretriz de Rentabilidade:</strong> A taxa de faturabilidade encerrou em <strong>${taxaFaturavel}</strong>. Recomenda-se manter o índice faturável acima de 70% para mitigar despesas ociosas na próxima competência.</p>`
    };
  }

  function buildStagesReportConfig(reportData, closing, deps) {
    const { esc, money } = resolveHelpers(deps);
    const report = reportData || {};
    let stages = Array.isArray(report.stages) ? report.stages : [];
    if (stages.length === 0 && Array.isArray(report.contracts)) {
      const stMap = {};
      report.contracts.forEach(ct => {
        (ct.stages || []).forEach(s => {
          const key = s.name || s.stage_name || s.stage_id || 'Etapa';
          if (!stMap[key]) stMap[key] = { stage: key, process_count: 0, avg_days: 0, cost: 0 };
          stMap[key].process_count += 1;
          stMap[key].cost += Number(s.cost ?? ((s.cost_cents || 0) / 100));
        });
      });
      stages = Object.values(stMap);
    }

    let totalProcessos = 0; let totalCustoFases = 0; let somaPonderadaDias = 0;
    stages.forEach(s => {
      const qtd = Number(s.process_count || s.processos || 0);
      totalProcessos += qtd;
      totalCustoFases += Number(s.cost || s.custo || 0);
      somaPonderadaDias += (qtd * Number(s.avg_days || s.dias || 0));
    });
    const tempoMedioGeral = totalProcessos > 0 ? Math.round(somaPonderadaDias / totalProcessos) : 0;

    const kpis = [
      { label: 'Data de Corte', value: closing.formattedClosingDate, sub: closing.isCustomCutoff ? 'Corte Definido' : 'Último Dia do Mês', color: '#EBB52C' },
      { label: 'Processos Ativos Auditados', value: totalProcessos.toLocaleString('pt-BR'), sub: `Posição em ${closing.formattedClosingDate}`, color: '#010E38' },
      { label: 'Tempo Médio em Fase', value: `${tempoMedioGeral} dias`, sub: 'Duração média ponderada', color: '#0284c7' },
      { label: 'Custo Alocado em Etapas', value: money(totalCustoFases), sub: 'Alocação técnica direta', color: '#10b981' },
      { label: 'Fases Mapeadas', value: stages.length.toString(), sub: 'Fluxo processual completo', color: '#d97706' }
    ];

    const stagesTableHtml = `
      <table class="report-table">
        <thead><tr><th>Fase / Etapa Processual</th><th style="text-align:right;">Processos em Andamento</th><th style="text-align:right;">Permanência Média</th><th style="text-align:right;">Custo Direto Acumulado</th><th style="text-align:right;">Custo Médio / Processo</th></tr></thead>
        <tbody>
          ${stages.map(s => {
            const qtd = Number(s.process_count || s.processos || 0);
            const custo = Number(s.cost || s.custo || 0);
            const dias = Number(s.avg_days || s.dias || 0);
            const unit = qtd > 0 ? (custo / qtd) : 0;
            return `<tr><td><strong>${esc(s.stage || s.etapa || 'Etapa')}</strong></td><td style="text-align:right;">${qtd}</td><td style="text-align:right;">${dias} dias</td><td style="text-align:right;">${money(custo)}</td><td style="text-align:right;">${money(unit)}</td></tr>`;
          }).join('')}
        </tbody>
        <tfoot><tr><td>TOTAL GERAL DO ACERVO</td><td style="text-align:right;">${totalProcessos}</td><td style="text-align:right;">${tempoMedioGeral} dias</td><td style="text-align:right;">${money(totalCustoFases)}</td><td style="text-align:right;">${money(totalProcessos > 0 ? totalCustoFases / totalProcessos : 0)}</td></tr></tfoot>
      </table>`;

    return {
      type: 'Etapas_Processuais',
      title: 'Demonstrativo de Fechamento de Fluxo Processual & Lead Time',
      badge: 'Controladoria & Prazos',
      themeColor: '#059669',
      closing,
      kpis,
      sections: [{ title: 'Distribuição do Acervo por Fase Processual', badge: `${totalProcessos} Casos Ativos`, contentHtml: stagesTableHtml }],
      conclusion: `<p style="margin:0 0 6px 0;"><strong>Status da Carteira:</strong> No fechamento em <strong>${esc(closing.formattedClosingDate)}</strong>, a banca mantém <strong>${totalProcessos} processos ativos</strong>, com permanência média global de <strong>${tempoMedioGeral} dias</strong> por etapa.</p><p style="margin:0;"><strong>Ponto de Atenção:</strong> Acompanhar rigorosamente as fases com lead time superior a 90 dias para acelerar a liquidação e o recebimento de honorários de êxito.</p>`
    };
  }

  function buildManagementReportConfig(mgmtData, closing, deps) {
    const { esc, money } = resolveHelpers(deps);
    const data = mgmtData || {};
    const atual = data.comparativo?.atual || {};
    const metaTarget = Number(data.meta_target ?? ((data.meta?.receita_centavos || 0) / 100));
    const rev = Number(data.financials?.gross_revenue ?? data.revenue ?? ((atual.receita_centavos || 0) / 100));
    const cost = Number(data.financials?.total_costs ?? data.costs ?? (((atual.custos_centavos || 0) + (atual.despesas_centavos || 0)) / 100));
    const resultado = rev - cost;
    const marginPct = rev > 0 ? ((resultado / rev) * 100) : 0;
    const atingPct = metaTarget > 0 ? ((rev / metaTarget) * 100).toFixed(1) + '%' : '0.0%';

    const kpis = [
      { label: 'Data de Corte', value: closing.formattedClosingDate, sub: closing.isCustomCutoff ? 'Corte Definido' : 'Último Dia do Mês', color: '#EBB52C' },
      { label: 'Meta Fixada', value: money(metaTarget), sub: `Competência ${closing.competenceLabel}`, color: '#010E38' },
      { label: 'Faturamento Realizado', value: money(rev), sub: `Atingimento: ${atingPct}`, color: '#10b981' },
      { label: 'Despesas & Custos', value: money(cost), sub: 'Execução orçamentária', color: '#e11d48' },
      { label: 'Resultado Líquido', value: money(resultado), sub: `Margem: ${marginPct.toFixed(1)}%`, color: '#0284c7' }
    ];

    const areas = Array.isArray(data.areas) ? data.areas : (Array.isArray(data.areas_selecionadas) ? data.areas_selecionadas : []);
    const areasTableHtml = areas.length > 0 ? `
      <table class="report-table">
        <thead><tr><th>Especialidade Jurídica</th><th style="text-align:right;">Receita Auferida</th><th style="text-align:right;">Custo Operacional</th><th style="text-align:right;">Resultado Líquido</th><th style="text-align:center;">Margem (%)</th><th style="text-align:center;">Participação</th></tr></thead>
        <tbody>
          ${areas.map(a => {
            const r = Number(a.receita || 0); const c = Number(a.custo || 0); const resArea = r - c;
            const m = r > 0 ? ((resArea / r) * 100).toFixed(1) + '%' : '0.0%';
            const part = rev > 0 ? ((r / rev) * 100).toFixed(1) + '%' : '0.0%';
            return `<tr><td><strong>${esc(a.area || 'Especialidade')}</strong></td><td style="text-align:right;">${money(r)}</td><td style="text-align:right;">${money(c)}</td><td style="text-align:right;color:${resArea >= 0 ? '#16a34a' : '#dc2626'};font-weight:700;">${money(resArea)}</td><td style="text-align:center;">${m}</td><td style="text-align:center;">${part}</td></tr>`;
          }).join('')}
        </tbody>
        <tfoot><tr><td>TOTAL GERAL DA BANCA</td><td style="text-align:right;">${money(rev)}</td><td style="text-align:right;">${money(cost)}</td><td style="text-align:right;">${money(resultado)}</td><td style="text-align:center;">${marginPct.toFixed(1)}%</td><td style="text-align:center;">100,0%</td></tr></tfoot>
      </table>` : '<p style="color:#64748b;padding:12px;text-align:center;">Nenhuma especialidade jurídica registrada no período.</p>';

    return {
      type: 'Metas_Orcamento',
      title: 'Demonstrativo de Fechamento Orçamentário & Rentabilidade por Especialidade',
      badge: 'Planejamento & Metas',
      themeColor: '#d97706',
      closing,
      kpis,
      sections: [{ title: 'Rentabilidade e Absorção por Especialidade Jurídica', badge: `${areas.length} Especialidades`, contentHtml: areasTableHtml }],
      conclusion: `<p style="margin:0 0 6px 0;"><strong>Encerramento de Metas:</strong> A banca alcançou <strong>${atingPct}</strong> da meta fixada para ${esc(closing.competenceLabel)} até a data de corte em <strong>${esc(closing.formattedClosingDate)}</strong>.</p><p style="margin:0;"><strong>Diretriz Estratégica:</strong> O resultado líquido consolidado foi de <strong>${money(resultado)}</strong>, reforçando o cumprimento das diretrizes de liquidez e sustentabilidade financeira.</p>`
    };
  }

  return {
    buildKpiCardsHtml,
    buildReportSectionsHtml,
    buildClosingDocumentHtml,
    buildHealthReportConfig,
    buildHoursReportConfig,
    buildStagesReportConfig,
    buildManagementReportConfig
  };
}));
