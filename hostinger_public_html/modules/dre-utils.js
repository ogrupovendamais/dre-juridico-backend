(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.DRE_DreUtils = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function isDreBasePurged(overrideFlag) {
    if (typeof overrideFlag === 'boolean') return overrideFlag;
    try {
      if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
        return globalThis.localStorage.getItem('dre_base_purged_flag') === 'true';
      }
    } catch (_) {
      // Ignore storage access errors in restricted contexts
    }
    return false;
  }

  function calculateDREFromEntries(entriesList, targetMonth, contractsList = [], isPurgedOverride) {
    const isPurged = isDreBasePurged(isPurgedOverride);
    const list = isPurged ? [] : (Array.isArray(entriesList) ? entriesList : []);

    const filtered = targetMonth
      ? list.filter(e => e.data && e.data.startsWith(targetMonth))
      : list;

    let recBruta = 0;
    let deducoes = 0;
    let custos = 0;
    let despPessoal = 0;
    let despComercial = 0;
    let despTecnologia = 0;
    let despAdmin = 0;
    let despOutras = 0;
    let resFinanceiro = 0;
    let tribLucro = 0;
    let patrimonialTotal = 0;
    const patrimoniaisItens = [];

    for (const e of filtered) {
      const v = Number(e.valor) || 0;
      const t = (e.tipo || '').toLowerCase();
      const d = (e.descricao || '').toLowerCase();
      const n = (e.nature_id || '').toLowerCase();

      if (t === 'receita') {
        recBruta += v;
      } else if (t === 'deducao') {
        deducoes += v;
      } else if (t === 'custo') {
        custos += v;
      } else if (t === 'despesa') {
        if (d.includes('software') || d.includes('tecnologia') || d.includes('sistema') || d.includes('ti') || n.includes('soft') || n.includes('tec')) {
          despTecnologia += v;
        } else if (d.includes('pessoal') || d.includes('equipe') || d.includes('folha') || d.includes('salário') || d.includes('pró-labore') || n.includes('folha') || n.includes('pessoal')) {
          despPessoal += v;
        } else if (d.includes('comercial') || d.includes('marketing') || d.includes('ads') || d.includes('anúncio') || d.includes('oab') || n.includes('mkt')) {
          despComercial += v;
        } else if (d.includes('aluguel') || d.includes('condomínio') || d.includes('admin') || d.includes('contador') || n.includes('admin')) {
          despAdmin += v;
        } else {
          despAdmin += v;
        }
      } else if (t === 'patrimonial') {
        patrimonialTotal += v;
        patrimoniaisItens.push(e);
      }
    }

    const recLiquida = Math.max(0, recBruta - deducoes);
    const resBruto = recLiquida - custos;
    const totalDesp = despPessoal + despComercial + despTecnologia + despAdmin + despOutras;
    const resOperacionalEbit = resBruto - totalDesp;
    const lair = resOperacionalEbit + resFinanceiro;
    const resLiquido = lair - tribLucro;
    const margemLiqPct = recLiquida > 0 ? (resLiquido / recLiquida) * 100 : 0;

    const cList = Array.isArray(contractsList) ? contractsList : [];
    const activeContracts = targetMonth
      ? cList.filter(c => {
          const s = c.signed_date || (c.created_at ? c.created_at.slice(0, 7) : '');
          return s.startsWith(targetMonth);
        })
      : cList;

    const isMkt = c => {
      if (c.origin === 'marketing' || c.origin === 'mkt') return true;
      if (c.origin === 'atendimento' || c.origin === 'desk') return false;
      const l = (c.label || '').toLowerCase();
      return l.includes('marketing') || l.includes('ads') || l.includes('mkt') || l.includes('seo') || l.includes('tech');
    };

    const mktContr = activeContracts.filter(isMkt);
    const deskContr = activeContracts.filter(c => !isMkt(c));
    const countMkt = mktContr.length;
    const countDesk = deskContr.length;
    const totalContr = activeContracts.length;

    const cacUnit = countMkt > 0 ? (despComercial / countMkt) : 0;
    const cacPct = recLiquida > 0 ? (despComercial / recLiquida) * 100 : 0;

    return {
      competencia: targetMonth || 'todas',
      dre: {
        receita_bruta: recBruta,
        deducoes_receita: deducoes,
        receita_liquida: recLiquida,
        custos_servicos: custos,
        resultado_bruto: resBruto,
        despesas_operacionais: {
          pessoal: despPessoal,
          administrativas: despAdmin,
          comerciais_oab: despComercial,
          tecnologicas: despTecnologia,
          outras: despOutras,
          total: totalDesp
        },
        resultado_operacional_ebit: resOperacionalEbit,
        resultado_financeiro: resFinanceiro,
        resultado_antes_tributos_lair: lair,
        tributos_sobre_lucro: tribLucro,
        resultado_liquido_exercicio: resLiquido,
        margem_liquida_pct: margemLiqPct,
        cac: {
          despesas_comerciais_g06: despComercial,
          total_contratos: totalContr,
          contratos_cadastrados: totalContr,
          contratos_marketing: countMkt,
          contratos_atendimento: countDesk,
          novos_clientes: totalContr,
          cac_unitario: cacUnit,
          cac_sobre_receita_pct: cacPct,
          status: countMkt > 0 ? 'Calibrado com contratos de marketing ativos' : 'Sem contratos de marketing no período',
          status_class: countMkt > 0 ? 'success' : 'neutral'
        },
        cac_operacional: {
          despesas_escritorio_total: totalDesp,
          despesas_pessoal: despPessoal,
          despesas_administrativas: despAdmin,
          despesas_comerciais: despComercial,
          despesas_tecnologia: despTecnologia,
          outras_operacionais: despOutras,
          total_contratos: totalContr,
          contratos_cadastrados: totalContr,
          contratos_marketing: countMkt,
          contratos_atendimento: countDesk,
          novos_clientes: totalContr,
          cac_unitario: countDesk > 0 ? (totalDesp / countDesk) : 0,
          cac_sobre_receita_pct: recLiquida > 0 ? (totalDesp / recLiquida) * 100 : 0,
          status: totalContr > 0 ? 'Calibrado com estrutura operacional ativa' : 'Sem contratos ativos',
          status_class: totalContr > 0 ? 'success' : 'neutral'
        },
        cac_total: {
          despesas_totais_cac: despComercial + totalDesp,
          total_contratos: totalContr,
          cac_unitario: totalContr > 0 ? ((despComercial + totalDesp) / totalContr) : 0,
          cac_sobre_receita_pct: recLiquida > 0 ? (((despComercial + totalDesp) / recLiquida) * 100) : 0,
          status: totalContr > 0 ? 'Consolidado operacional e comercial' : 'Sem movimentações',
          status_class: totalContr > 0 ? 'success' : 'neutral'
        }
      },
      operacoes_nao_dre_patrimoniais: {
        total: patrimonialTotal,
        status: patrimonialTotal > 0 ? 'Distribuição aos sócios e sócias da banca (regra CPC / CFOAB)' : 'Nenhuma movimentação patrimonial no período',
        aviso: 'Movimentações patrimoniais não transitam pelo resultado operacional (DRE).',
        detalhes: [
          {
            grupo: 'G11',
            nome: 'Distribuição Proporcional de Resultados aos Sócios',
            total_reais: patrimonialTotal,
            qtd_lancamentos: patrimoniaisItens.length,
            itens: patrimoniaisItens
          }
        ]
      }
    };
  }

  function filterEntriesForDreGroup(entriesList, targetGroups, targetMonth) {
    const grps = (targetGroups || '').split(',').map(s => s.trim().toUpperCase());
    return (entriesList || []).filter(e => {
      if (targetMonth && (!e.data || !e.data.startsWith(targetMonth))) return false;
      const t = (e.tipo || '').toLowerCase();
      const d = (e.descricao || '').toLowerCase();

      if (grps.includes('G01')) {
        if (t === 'receita') return true;
      }
      if (grps.includes('G02')) {
        if (t === 'deducao') return true;
      }
      if (grps.includes('G01,G02') || (grps.includes('G01') && grps.includes('G02'))) {
        if (t === 'receita' || t === 'deducao') return true;
      }
      if (grps.includes('G03')) {
        if (t === 'custo') return true;
      }
      if (grps.includes('G04')) {
        if (t === 'despesa' && (d.includes('pessoal') || d.includes('equipe') || d.includes('folha') || d.includes('salário') || d.includes('pró-labore'))) return true;
      }
      if (grps.includes('G05')) {
        if (t === 'despesa' && (d.includes('aluguel') || d.includes('condomínio') || d.includes('admin') || d.includes('contador'))) return true;
      }
      if (grps.includes('G06')) {
        if (t === 'despesa' && (d.includes('comercial') || d.includes('marketing') || d.includes('ads') || d.includes('oab'))) return true;
      }
      if (grps.includes('G07')) {
        if (t === 'despesa' && (d.includes('software') || d.includes('sistema') || d.includes('tecnologia') || d.includes('ti'))) return true;
      }
      if (grps.includes('G08')) {
        if (t === 'despesa') return true;
      }
      if (grps.includes('G11') || grps.includes('PATRIMONIAL')) {
        if (t === 'patrimonial') return true;
      }
      return false;
    }).map(e => ({
      id: e.id,
      date: e.data,
      description: e.descricao,
      amount: Number(e.valor) || 0,
      operation_type: (e.tipo || 'receita').toUpperCase(),
      nature_name: e.nature_id || 'Geral',
      nature_code: targetGroups,
      area: e.area || 'Jurídico',
      customer_name: e.customer_name || ''
    }));
  }

  return {
    calculateDREFromEntries: calculateDREFromEntries,
    filterEntriesForDreGroup: filterEntriesForDreGroup
  };
}));
