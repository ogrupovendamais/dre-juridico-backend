(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.DRE_ClosingUtils = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function resolveOfficeName(officeNameOverride) {
    if (officeNameOverride) return officeNameOverride;
    try {
      if (typeof globalThis !== 'undefined') {
        if (globalThis.user && globalThis.user.office) return globalThis.user.office;
        if (globalThis.localStorage) {
          return globalThis.localStorage.getItem('dre_current_office') || 'Escritório de Advocacia';
        }
      }
    } catch (_) {
      // Ignore storage access errors
    }
    return 'Escritório de Advocacia';
  }

  function calculateMonthLastDayDate(monthStr) {
    if (!monthStr || !monthStr.includes('-')) {
      const now = new Date();
      monthStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    }
    const [yyyy, mm] = monthStr.split('-').map(Number);
    const lastDate = new Date(yyyy, mm, 0); // Dia 0 do próximo mês = último dia do mês atual
    const lastDay = lastDate.getDate();
    return `${yyyy}-${String(mm).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
  }

  function getClosingDateDetails(monthStr, customDateStr, officeNameOverride, nowOverride) {
    const now = nowOverride instanceof Date ? nowOverride : new Date();
    if (!monthStr || !monthStr.includes('-')) {
      monthStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    }
    const [yyyy, mm] = monthStr.split('-').map(Number);
    const defaultLastDate = new Date(yyyy, mm, 0);
    const defaultLastDay = defaultLastDate.getDate();

    let closingYear = yyyy;
    let closingMonth = mm;
    let closingDay = defaultLastDay;

    if (customDateStr && customDateStr.includes('-')) {
      const parts = customDateStr.split('-').map(Number);
      if (parts.length === 3 && !isNaN(parts[0]) && !isNaN(parts[1]) && !isNaN(parts[2])) {
        closingYear = parts[0];
        closingMonth = parts[1];
        closingDay = parts[2];
      }
    }

    const monthNames = [
      'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
      'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
    ];
    const monthName = monthNames[mm - 1] || 'Competência';
    const genDate = `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()} às ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    const isCustomCutoff = (closingDay !== defaultLastDay || closingMonth !== mm || closingYear !== yyyy);

    return {
      monthStr,
      year: yyyy,
      month: mm,
      monthName,
      lastDay: closingDay,
      defaultLastDay,
      isCustomCutoff,
      formattedClosingDate: `${String(closingDay).padStart(2, '0')}/${String(closingMonth).padStart(2, '0')}/${closingYear}`,
      cutoffIso: `${closingYear}-${String(closingMonth).padStart(2, '0')}-${String(closingDay).padStart(2, '0')}`,
      competenceLabel: `${monthName} de ${yyyy}`,
      generationTimestamp: genDate,
      officeName: resolveOfficeName(officeNameOverride)
    };
  }

  return {
    calculateMonthLastDayDate: calculateMonthLastDayDate,
    getClosingDateDetails: getClosingDateDetails
  };
}));
