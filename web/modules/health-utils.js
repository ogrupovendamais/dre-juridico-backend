(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.DRE_HealthUtils = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function defaultMonthFallback() {
    if (typeof globalThis !== 'undefined' && typeof globalThis.localIsoMonth === 'function') {
      return globalThis.localIsoMonth();
    }
    const now = new Date();
    return now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0');
  }

  function getDefaultHealthData(month) {
    return {
      month: month || defaultMonthFallback(),
      leads: 45,
      qualified: 32,
      unqualified: 13,
      scheduled: 20,
      conducted: 16,
      proposals: 12,
      contracts: 5,
      sla: 12,
      loss_reason: 'Preço / Honorários',
      follow_up: 8,
      sources: {
        ads: 18,
        organic: 9,
        referral: 14,
        other: 4
      }
    };
  }

  function calcCommercialInsights(d) {
    const leads = Math.max(0, Number(d.leads || 0));
    const qualified = Math.max(0, Number(d.qualified || 0));
    const unqualified = Math.max(0, Number(d.unqualified || 0));
    const scheduled = Math.max(0, Number(d.scheduled || 0));
    const conducted = Math.max(0, Number(d.conducted || 0));
    const proposals = Math.max(0, Number(d.proposals || 0));
    const contractCount = Math.max(0, Number(d.contracts || 0));
    const sla = Math.max(1, Number(d.sla || 15));
    const lossReason = d.loss_reason || 'Preço / Honorários';
    const followUp = Math.max(0, Number(d.follow_up || 0));

    // Taxas de conversão entre etapas adjacentes
    const rQual = leads > 0 ? (qualified / leads) * 100 : 0;
    const rSched = qualified > 0 ? (scheduled / qualified) * 100 : 0;
    const rCond = scheduled > 0 ? (conducted / scheduled) * 100 : 0;
    const rProp = conducted > 0 ? (proposals / conducted) * 100 : 0;
    const rCont = proposals > 0 ? (contractCount / proposals) * 100 : 0;
    const overallRate = leads > 0 ? (contractCount / leads) * 100 : 0;

    // Análise do ponto crítico (maior taxa de ruptura relativa)
    const stages = [
      { id: 'qual', name: 'Qualificação de Entrada', from: leads, to: qualified, rate: rQual, drop: 100 - rQual, desc: 'Perda de contatos sem perfil na triagem inicial' },
      { id: 'sched', name: 'Agendamento de Reuniões', from: qualified, to: scheduled, rate: rSched, drop: 100 - rSched, desc: 'Qualificados que não converteram em consulta agendada' },
      { id: 'cond', name: 'Comparecimento (Presença)', from: scheduled, to: conducted, rate: rCond, drop: 100 - rCond, desc: 'No-show / faltas em reuniões marcadas com advogados' },
      { id: 'prop', name: 'Elaboração de Propostas', from: conducted, to: proposals, rate: rProp, drop: 100 - rProp, desc: 'Consultas que não avançaram para envio de honorários' },
      { id: 'cont', name: 'Fechamento de Contratos', from: proposals, to: contractCount, rate: rCont, drop: 100 - rCont, desc: 'Propostas enviadas que não culminaram em assinatura' }
    ];

    const validStages = stages.filter(s => s.from > 0);
    const weakest = validStages.length ? validStages.reduce((prev, curr) => (curr.drop > prev.drop ? curr : prev)) : stages[2];

    // Status de Saúde Operacional
    let healthKey = 'healthy';
    let healthLabel = 'Saudável (Operação Eficiente)';
    let healthClass = 'healthy';
    let healthBadge = '🟢 Saudável';

    if (sla > 35 || overallRate < 6) {
      healthKey = 'critical';
      healthLabel = 'Crítico (Ruptura Comercial)';
      healthClass = 'critical';
      healthBadge = '🔴 Crítico';
    } else if (sla > 18 || overallRate < 11) {
      healthKey = 'warning';
      healthLabel = 'Atenção (Gargalo Ativo)';
      healthClass = 'warning';
      healthBadge = '🟡 Atenção';
    }

    // Canal campeão
    const sources = d.sources || { ads: 0, organic: 0, referral: 0, other: 0 };
    const sourceList = [
      { key: 'ads', label: 'Anúncios Online', count: Number(sources.ads || 0) },
      { key: 'organic', label: 'Orgânico / Conteúdo', count: Number(sources.organic || 0) },
      { key: 'referral', label: 'Indicações / Parceiros', count: Number(sources.referral || 0) },
      { key: 'other', label: 'Balcão / Outros', count: Number(sources.other || 0) }
    ];
    const totalSrc = sourceList.reduce((acc, s) => acc + s.count, 0) || leads;
    const champion = sourceList.reduce((prev, curr) => (curr.count > prev.count ? curr : prev), sourceList[0]);
    const champPct = totalSrc > 0 ? ((champion.count / totalSrc) * 100).toFixed(0) : '0';

    // Formatar rótulo do mês
    const [y, m] = (d.month || '').split('-');
    const monthNames = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
    const monthLabel = m ? `${monthNames[parseInt(m, 10) - 1]} de ${y}` : 'Período Atual';

    // Geração inteligente de diagnóstico
    let bottleneckText = '';
    let hypothesisText = '';

    if (weakest.id === 'qual') {
      bottleneckText = `Ruptura na <strong>Qualificação (${weakest.drop.toFixed(1)}% de descarte)</strong>. De ${leads} leads recebidos, ${unqualified} contatos foram desqualificados por falta de aderência ao perfil do escritório.`;
      hypothesisText = `<strong>Ação recomendada:</strong> Refinar criativos e segmentação de campanhas. Adicionar perguntas de triagem prévia no formulário/WhatsApp para poupar o tempo da equipe comercial.`;
    } else if (weakest.id === 'sched') {
      bottleneckText = `Gargalo no <strong>Agendamento (${weakest.drop.toFixed(1)}% de perda)</strong>. Houve ${qualified} contatos qualificados, porém apenas ${scheduled} agendaram uma consulta inicial.`;
      hypothesisText = `<strong>Ação recomendada:</strong> Reduzir o tempo de resposta (SLA atual: ${sla} min) para menos de 10 min. Implementar roteiro de ligação imediata ao invés de mensagens passivas.`;
    } else if (weakest.id === 'cond') {
      bottleneckText = `Ruptura no <strong>Comparecimento / No-Show (${weakest.drop.toFixed(1)}% de faltas)</strong>. Das ${scheduled} reuniões agendadas, apenas ${conducted} foram realizadas (${scheduled - conducted} faltas).`;
      hypothesisText = `<strong>Ação recomendada:</strong> Implementar régua de confirmação multicanal via WhatsApp (24 horas antes e 2 horas antes com envio do link da sala/endereço).`;
    } else if (weakest.id === 'prop') {
      bottleneckText = `Queda na <strong>Apresentação de Proposta (${weakest.drop.toFixed(1)}% sem proposta)</strong>. Foram realizadas ${conducted} reuniões, mas somente ${proposals} clientes receberam minuta ou proposta formal de honorários.`;
      hypothesisText = `<strong>Ação recomendada:</strong> Padronizar modelos de propostas com entrega em até 24 horas após a reunião, evitando o esfriamento da urgência do cliente.`;
    } else {
      bottleneckText = `Ruptura no <strong>Fechamento da Proposta (${weakest.drop.toFixed(1)}% de recusa)</strong>. De ${proposals} propostas apresentadas, apenas ${contractCount} contratos foram efetivamente fechados.`;
      hypothesisText = `<strong>Ação recomendada:</strong> Tratar a principal objeção ('${lossReason}'). Testar parcelamento de honorários iniciais ou estruturação mista (fixo menor + êxito).`;
    }

    return {
      leads, qualified, unqualified, scheduled, conducted, proposals, contracts: contractCount,
      sla, lossReason, followUp, overallRate,
      rQual, rSched, rCond, rProp, rCont,
      stages, weakest,
      healthBadge, healthLabel, healthClass,
      champion, champPct, totalSrc, sourceList,
      monthLabel,
      factText: `Em <strong>${monthLabel}</strong>, o escritório registrou <strong>${leads} novos leads</strong> e converteu <strong>${contractCount} contratos</strong> (${overallRate.toFixed(1)}% de conversão geral). O tempo médio de primeiro contato foi de <strong>${sla} minutos</strong>.`,
      bottleneckText,
      lossText: `Principal motivo de perda: <strong>${lossReason}</strong>. Existem atualmente <strong>${followUp} clientes em follow-up ativo</strong> na carteira, com potencial de recuperação direta de honorários.`,
      hypothesisText
    };
  }

  return {
    getDefaultHealthData: getDefaultHealthData,
    calcCommercialInsights: calcCommercialInsights
  };
}));
