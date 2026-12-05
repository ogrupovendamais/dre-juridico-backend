(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.DRE_EntriesUtils = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function getEntryNatureName(e, naturesList) {
    if (!e || !e.nature_id || !Array.isArray(naturesList)) return '';
    const n = naturesList.find(x => String(x.id) === String(e.nature_id));
    return n ? n.name : '';
  }

  function filterEntriesList(entriesList, filters, naturesList) {
    const list = Array.isArray(entriesList) ? entriesList : [];
    const f = filters || {};
    const q = (f.q || '').trim().toLocaleLowerCase('pt-BR');
    const kind = f.kind || '';
    const natureId = f.natureId || '';
    const month = f.month || '';
    const dateFrom = f.dateFrom || '';
    const dateTo = f.dateTo || '';

    return list.filter(e => {
      const natName = getEntryNatureName(e, naturesList);
      if (q && !(String(e.descricao) + ' ' + String(e.area) + ' ' + natName).toLocaleLowerCase('pt-BR').includes(q)) return false;
      if (kind === 'saidas') {
        if (e.tipo !== 'despesa' && e.tipo !== 'custo') return false;
      } else if (kind && e.tipo !== kind) {
        return false;
      }
      if (natureId && String(e.nature_id || '') !== String(natureId)) return false;
      if (month && !(e.data || '').startsWith(month)) return false;
      if (dateFrom && (e.data || '') < dateFrom) return false;
      if (dateTo && (e.data || '') > dateTo) return false;
      return true;
    });
  }

  return {
    getEntryNatureName: getEntryNatureName,
    filterEntriesList: filterEntriesList
  };
}));
