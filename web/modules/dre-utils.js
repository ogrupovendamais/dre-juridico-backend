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

  function buildNaturesIndex(naturesList) {
    const src = Array.isArray(naturesList) && naturesList.length
      ? naturesList
      : (typeof globalThis !== 'undefined' && Array.isArray(globalThis.operationNatures) ? globalThis.operationNatures : []);
    const natureById = new Map();
    const subById = new Map();
    for (const nat of src) {
      if (!nat || !nat.id) continue;
      natureById.set(String(nat.id), nat);
      if (Array.isArray(nat.subcategories)) {
        for (const sub of nat.subcategories) {
          if (sub && sub.id) subById.set(String(sub.id), sub);
        }
      }
    }
    return { natureById, subById };
  }

  function resolveEntryDreGroup(e, naturesIndex) {
    const nat = e && e.nature_id ? naturesIndex.natureById.get(String(e.nature_id)) : null;
    if (nat && nat.group_id) {
      const g = String(nat.group_id).trim().toUpperCase();
      if (g === 'G11') return { group: 'G99', fromNature: true, nature: nat };
      return { group: g, fromNature: true, nature: nat };
    }
    const t = (e.tipo || '').toLowerCase();
    const d = (e.descricao || '').toLowerCase();
    const n = (e.nature_id || '').toLowerCase();
    if (t === 'receita') return { group: 'G01', fromNature: false, nature: null };
    if (t === 'deducao') return { group: 'G02', fromNature: false, nature: null };
    if (t === 'custo') return { group: 'G03', fromNature: false, nature: null };
    if (t === 'patrimonial') return { group: 'G99', fromNature: false, nature: null };
    if (t === 'despesa') return { group: classifyExpenseGroup(d, n), fromNature: false, nature: null };
    return { group: 'G05', fromNature: false, nature: null };
  }

  function calculateDREFromEntries(entriesList, targetMonth, contractsList = [], isPurgedOverride, naturesList = []) {
    const isPurged = isDreBasePurged(isPurgedOverride);
    const list = isPurged ? [] : (Array.isArray(entriesList) ? entriesList : []);
    const naturesIndex = buildNaturesIndex(naturesList);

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
    const patByNature = new Map();
    const areaMap = new Map();

    for (const e of filtered) {
      const v = Number(e.valor) || 0;
      const t = (e.tipo || '').toLowerCase();
      const { group: grp, nature: nat } = resolveEntryDreGroup(e, naturesIndex);
      const areaName = (e.area && String(e.area).trim()) ? String(e.area).trim() : 'Geral';
      if (!areaMap.has(areaName)) {
        areaMap.set(areaName, { area: areaName, receita: 0, deducao: 0, custo: 0, despesa: 0, financeiro: 0, tributos: 0, patrimonial: 0, qtd: 0 });
      }
      const aRow = areaMap.get(areaName);
      aRow.qtd += 1;

      if (grp === 'G01') {
        recBruta += v;
        aRow.receita += v;
      } else if (grp === 'G02') {
        deducoes += v;
        aRow.deducao += v;
      } else if (grp === 'G03') {
        custos += v;
        aRow.custo += v;
      } else if (grp === 'G04') {
        despPessoal += v;
        aRow.despesa += v;
      } else if (grp === 'G05') {
        despAdmin += v;
        aRow.despesa += v;
      } else if (grp === 'G06') {
        despComercial += v;
        aRow.despesa += v;
      } else if (grp === 'G07') {
        despTecnologia += v;
        aRow.despesa += v;
      } else if (grp === 'G08') {
        if (t === 'receita') {
          despOutras -= v;
          aRow.receita += v;
        } else {
          despOutras += v;
          aRow.despesa += v;
        }
      } else if (grp === 'G09') {
        if (t === 'receita') {
          resFinanceiro += v;
          aRow.financeiro += v;
        } else {
          resFinanceiro -= v;
          aRow.financeiro -= v;
        }
      } else if (grp === 'G10') {
        tribLucro += v;
        aRow.tributos += v;
      } else if (grp === 'G99') {
        patrimonialTotal += v;
        aRow.patrimonial += v;
        patrimoniaisItens.push(e);
        const natKey = nat ? nat.id : (e.nature_id || 'G99');
        if (!patByNature.has(natKey)) {
          patByNature.set(natKey, {
            grupo: 'G99',
            nature_code: nat?.code || 'G99',
            nature_name: nat?.name || 'Operação Patrimonial / Transitória',
            nome: nat?.name || 'Distribuição / Movimentação Patrimonial',
            total_reais: 0,
            qtd_lancamentos: 0,
            itens: []
          });
        }
        const pGrp = patByNature.get(natKey);
        pGrp.total_reais += v;
        pGrp.qtd_lancamentos += 1;
        pGrp.itens.push(e);
      }
    }

    const resultadoPorArea = Array.from(areaMap.values()).map(r => {
      const recLiqArea = Math.max(0, r.receita - r.deducao);
      const resArea = recLiqArea - r.custo - r.despesa + r.financeiro - r.tributos;
      const margemArea = recLiqArea > 0 ? Number(((resArea / recLiqArea) * 100).toFixed(1)) : 0;
      return { ...r, receita_liquida: recLiqArea, resultado: resArea, margem_pct: margemArea };
    }).sort((a, b) => Math.abs(b.resultado) - Math.abs(a.resultado) || b.receita - a.receita);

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
      resultado_por_area: resultadoPorArea,
      operacoes_nao_dre_patrimoniais: {
        total: patrimonialTotal,
        status: patrimonialTotal > 0 ? 'Movimentações patrimoniais e transitórias (regra CPC / CFOAB)' : 'Nenhuma movimentação patrimonial no período',
        aviso: 'Movimentações patrimoniais não transitam pelo resultado operacional (DRE).',
        detalhes: patByNature.size > 0
          ? Array.from(patByNature.values())
          : [{
              grupo: 'G11',
              nome: 'Distribuição Proporcional de Resultados aos Sócios',
              total_reais: patrimonialTotal,
              qtd_lancamentos: patrimoniaisItens.length,
              itens: patrimoniaisItens
            }]
      }
    };
  }

  function classifyExpenseGroup(d, n) {
    if (d.includes('software') || d.includes('tecnologia') || d.includes('sistema') || /\bti\b/.test(d) || n.includes('soft') || n.includes('tec')) {
      return 'G07';
    }
    if (d.includes('pessoal') || d.includes('equipe') || d.includes('folha') || d.includes('salário') || d.includes('pró-labore') || n.includes('folha') || n.includes('pessoal')) {
      return 'G04';
    }
    if (d.includes('comercial') || d.includes('marketing') || d.includes('ads') || d.includes('anúncio') || d.includes('oab') || n.includes('mkt')) {
      return 'G06';
    }
    return 'G05';
  }

  function filterEntriesForDreGroup(entriesList, targetGroups, targetMonth, naturesList = []) {
    const grps = (targetGroups || '').split(',').map(s => s.trim().toUpperCase());
    const hasPatGroup = grps.includes('G11') || grps.includes('G99') || grps.includes('PATRIMONIAL');
    const naturesIndex = buildNaturesIndex(naturesList);

    return (entriesList || []).filter(e => {
      if (targetMonth && (!e.data || !e.data.startsWith(targetMonth))) return false;
      const t = (e.tipo || '').toLowerCase();
      const resolved = resolveEntryDreGroup(e, naturesIndex);

      if (resolved.fromNature) {
        if (resolved.group === 'G99') return hasPatGroup;
        return grps.includes(resolved.group);
      }

      if (grps.includes('G01') && t === 'receita') return true;
      if (grps.includes('G02') && t === 'deducao') return true;
      if ((grps.includes('G01,G02') || (grps.includes('G01') && grps.includes('G02'))) && (t === 'receita' || t === 'deducao')) return true;
      if (grps.includes('G03') && t === 'custo') return true;
      if (t === 'despesa') {
        if (grps.includes('G08')) return true;
        if (grps.includes(resolved.group)) return true;
      }
      if (hasPatGroup && t === 'patrimonial') return true;
      return false;
    }).map(e => {
      const nat = e.nature_id ? naturesIndex.natureById.get(String(e.nature_id)) : null;
      const sub = e.subcategory_id ? naturesIndex.subById.get(String(e.subcategory_id)) : null;
      return {
        id: e.id,
        source: 'entry',
        date: e.data,
        description: e.descricao,
        amount: Number(e.valor) || 0,
        operation_type: (e.tipo || 'receita').toUpperCase(),
        nature_name: nat ? nat.name : (e.nature_id || 'Geral'),
        nature_code: nat?.code || targetGroups,
        subcategory_id: e.subcategory_id || null,
        subcategory_name: sub ? sub.name : '',
        area: e.area || 'Geral',
        customer_name: e.customer_name || ''
      };
    });
  }

  return {
    calculateDREFromEntries: calculateDREFromEntries,
    filterEntriesForDreGroup: filterEntriesForDreGroup
  };
}));
