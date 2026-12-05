(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.DRE_StagesUtils = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var LEGAL_AREA_DICT = {
    civel: 'Direito Cível',
    trabalhista: 'Direito Trabalhista',
    tributario: 'Direito Tributário',
    previdenciario: 'Direito Previdenciário',
    societario: 'Direito Societário',
    empresarial: 'Direito Empresarial',
    consumidor: 'Direito do Consumidor',
    familia: 'Família e Sucessões',
    geral: 'Área Geral'
  };

  var STAGE_STATUS_BADGES = {
    PLANEJADA: '<span class="stage-status-badge stage-status-planned"><span style="line-height:1;">📅</span><span>Planejada</span></span>',
    EM_ANDAMENTO: '<span class="stage-status-badge stage-status-progress"><span style="line-height:1;">⚡</span><span>Em Andamento</span></span>',
    CONCLUIDA: '<span class="stage-status-badge stage-status-done"><span style="line-height:1;">✓</span><span>Concluída</span></span>',
    NAO_APLICAVEL: '<span class="stage-status-badge stage-status-na"><span style="line-height:1;">⊘</span><span>Não Aplicável</span></span>'
  };

  function formatLegalAreaName(rawArea) {
    if (!rawArea) return 'Área Geral';
    var clean = String(rawArea).trim().toLowerCase();
    if (LEGAL_AREA_DICT[clean]) return LEGAL_AREA_DICT[clean];
    return clean.charAt(0).toUpperCase() + clean.slice(1);
  }

  function buildStageDeviationBadge(sDev) {
    if (sDev === null || sDev === undefined || sDev === '') {
      return '<span class="stage-dev-badge stage-dev-muted">Sem orçamento</span>';
    }
    var val = Number(sDev);
    if (!Number.isFinite(val)) {
      return '<span class="stage-dev-badge stage-dev-muted">Sem orçamento</span>';
    }
    if (val > 20) {
      return '<span class="stage-dev-badge stage-dev-alert">+' + val.toFixed(1) + '%</span>';
    }
    if (val < -20) {
      return '<span class="stage-dev-badge stage-dev-info">' + val.toFixed(1) + '%</span>';
    }
    return '<span class="stage-dev-badge stage-dev-ok">' + val.toFixed(1) + '%</span>';
  }

  function computeStageProgress(sPlanned, sActual) {
    var pct = sPlanned > 0 ? (sActual / sPlanned * 100) : 0;
    var barColor = pct > 100 ? '#ef4444' : (pct > 80 ? '#f59e0b' : '#10b981');
    return { pct: pct, barColor: barColor };
  }

  return {
    STAGE_STATUS_BADGES: STAGE_STATUS_BADGES,
    formatLegalAreaName: formatLegalAreaName,
    buildStageDeviationBadge: buildStageDeviationBadge,
    computeStageProgress: computeStageProgress
  };
}));
