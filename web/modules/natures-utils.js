(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.DRE_NaturesUtils = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function defaultEsc(v) {
    if (typeof globalThis !== 'undefined' && typeof globalThis.esc === 'function') {
      return globalThis.esc(v);
    }
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function getDeduplicatedNatures(list) {
    const seen = new Set();
    return (Array.isArray(list) ? list : []).filter(n => {
      if (!n || !n.name) return false;
      const key = (n.group_id || '') + '|' + String(n.name).trim().toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  function getEffectiveNatureOperationType(kind) {
    return kind || 'receita';
  }

  function renderNatureOptionsHtml(naturesList, selectedId, placeholder = 'Selecione a natureza...', escFn) {
    const esc = typeof escFn === 'function' ? escFn : defaultEsc;
    if (!naturesList || !naturesList.length) {
      return `<option value="">${placeholder}</option>`;
    }

    // Agrupar por grupo DRE (ex: G01 - Receitas Brutas)
    const groupsMap = new Map();
    naturesList.forEach(n => {
      const gKey = n.group_id || 'OUTROS';
      const gName = n.group_name ? `${n.group_code || n.group_id} - ${n.group_name}` : (n.group_code || n.group_id || 'Outros');
      if (!groupsMap.has(gKey)) {
        groupsMap.set(gKey, { label: gName, items: [] });
      }
      groupsMap.get(gKey).items.push(n);
    });

    let html = `<option value="">${placeholder}</option>`;
    for (const [_, grp] of groupsMap.entries()) {
      grp.items.sort((a, b) => (a.code || '').localeCompare(b.code || '', undefined, { numeric: true }));
      const opts = grp.items.map(n => {
        const isSel = n.id === selectedId ? 'selected' : '';
        const customTag = n.is_system_default === 0 ? ' [Escritório]' : '';
        return `<option value="${esc(n.id)}" ${isSel}>${esc(n.code)} · ${esc(n.name)}${customTag}</option>`;
      }).join('');
      html += `<optgroup label="${esc(grp.label)}">${opts}</optgroup>`;
    }
    return html;
  }

  function getNextNatureCode(groupId, naturesList) {
    if (!groupId) return '';
    const list = Array.isArray(naturesList) ? naturesList : [];
    const prefixNum = groupId.replace(/^G/, '').padStart(2, '0');
    const prefix = prefixNum + '.';
    const existingCodes = new Set(list.map(n => (n.code || '').trim()));

    let maxSeq = 0;
    list.forEach(n => {
      const code = (n.code || '').trim();
      if (code.startsWith(prefix)) {
        const suffix = code.slice(prefix.length);
        const num = parseInt(suffix, 10);
        if (!isNaN(num) && num > maxSeq) {
          maxSeq = num;
        }
      }
    });

    let candidateNum = maxSeq + 1;
    while (candidateNum < 1000) {
      const candidateCode = `${prefix}${String(candidateNum).padStart(2, '0')}`;
      if (!existingCodes.has(candidateCode)) {
        return candidateCode;
      }
      candidateNum++;
    }
    return `${prefix}01`;
  }

  return {
    getDeduplicatedNatures: getDeduplicatedNatures,
    getEffectiveNatureOperationType: getEffectiveNatureOperationType,
    renderNatureOptionsHtml: renderNatureOptionsHtml,
    getNextNatureCode: getNextNatureCode
  };
}));
