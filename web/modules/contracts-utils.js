(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.DRE_ContractsUtils = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const CONTRACT_SUBORIGINS = {
    marketing: [
      { value: 'google_ads', label: 'Google Ads (Pesquisa / Tráfego Pago)' },
      { value: 'meta_ads', label: 'Meta Ads (Instagram / Facebook)' },
      { value: 'site_seo', label: 'Site Institucional / Busca Orgânica (SEO)' },
      { value: 'redes_sociais', label: 'Redes Sociais / Conteúdo Digital' },
      { value: 'jusbrasil', label: 'Plataformas Jurídicas (Jusbrasil / Portais)' },
      { value: 'evento_palestra', label: 'Eventos / Webinars / Palestras' },
      { value: 'outros_mkt', label: 'Outro Canal de Marketing' }
    ],
    atendimento: [
      { value: 'indicacao_cliente', label: 'Indicação de Cliente da Banca' },
      { value: 'indicacao_parceiro', label: 'Indicação de Parceiro / Outro Advogado' },
      { value: 'balcao_espontaneo', label: 'Balcão / Procura Espontânea (Presencial/Tel)' },
      { value: 'carteira_antiga', label: 'Carteira Ativa / Demanda Recorrente' },
      { value: 'networking_socios', label: 'Relacionamento Direto / Networking dos Sócios' },
      { value: 'reativacao', label: 'Reativação de Ex-Cliente' },
      { value: 'outros_atendimento', label: 'Outro Canal de Atendimento' }
    ]
  };

  function getSuboriginLabel(origin, subVal) {
    if (!subVal) return '';
    const all = [...(CONTRACT_SUBORIGINS.marketing || []), ...(CONTRACT_SUBORIGINS.atendimento || [])];
    const found = all.find(s => s.value === subVal);
    return found ? found.label : subVal;
  }

  function formatPtDate(iso) {
    if (!iso) return '—';
    const s = iso.slice(0, 10);
    const parts = s.split('-');
    if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
    return iso;
  }

  return {
    CONTRACT_SUBORIGINS: CONTRACT_SUBORIGINS,
    getSuboriginLabel: getSuboriginLabel,
    formatPtDate: formatPtDate
  };
}));
