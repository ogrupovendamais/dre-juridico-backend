(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.DRE_CoreUtils = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function money(n) {
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(
      Number.isFinite(Number(n)) ? Number(n) : 0
    );
  }

  function esc(x) {
    if (x == null) return '';
    return String(x).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] || c;
    });
  }

  function localIsoMonth(d) {
    var dt = d || new Date();
    return dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0');
  }

  function localIsoDate(d) {
    var dt = d || new Date();
    return dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0') + '-' + String(dt.getDate()).padStart(2, '0');
  }

  function formatHoursMinutes(m) {
    if (m == null || isNaN(m)) return '0h 00min';
    var total = Math.round(Number(m));
    var isNeg = total < 0;
    var abs = Math.abs(total);
    var h = Math.floor(abs / 60);
    var min = abs % 60;
    return (isNeg ? '-' : '') + h + 'h ' + String(min).padStart(2, '0') + 'min';
  }

  async function sha256hex28(message) {
    var bytes = new TextEncoder().encode(message);
    var digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest), function (b) {
      return b.toString(16).padStart(2, '0');
    }).join('');
  }

  function computeEntriesTotals(entriesList, selMonth) {
    var safeList = Array.isArray(entriesList) ? entriesList : [];
    var list = selMonth
      ? safeList.filter(function (e) { return e.data && e.data.startsWith(selMonth); })
      : safeList;
    var sum = function (t) {
      return list.filter(function (e) { return e.tipo === t; }).reduce(function (a, e) { return a + (Number(e.valor) || 0); }, 0);
    };
    var receita = sum('receita');
    var custo = sum('custo');
    var despesa = sum('despesa');
    var patrimonial = sum('patrimonial');
    return {
      receita: receita,
      custo: custo,
      despesa: despesa,
      patrimonial: patrimonial,
      resultado: receita - custo - despesa,
      margem: receita > 0 ? ((receita - custo - despesa) / receita) * 100 : null,
      count: list.length,
      month: selMonth || ''
    };
  }

  return {
    money: money,
    esc: esc,
    localIsoMonth: localIsoMonth,
    localIsoDate: localIsoDate,
    formatHoursMinutes: formatHoursMinutes,
    sha256hex28: sha256hex28,
    computeEntriesTotals: computeEntriesTotals
  };
}));
