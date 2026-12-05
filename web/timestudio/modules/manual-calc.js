(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.TS_ManualCalc = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function formatMinutesHuman(totalMinutes) {
    if (!totalMinutes || totalMinutes <= 0) return '0 min';
    const hrs = Math.floor(totalMinutes / 60);
    const mins = Math.round(totalMinutes % 60);
    if (hrs > 0 && mins > 0) return `${hrs}h ${String(mins).padStart(2, '0')}min`;
    if (hrs > 0) return `${hrs}h 00min`;
    return `${mins} min`;
  }

  function computeManualMinutes(startVal, endVal, pauseMinutes) {
    if (!startVal || !endVal) return null;
    const [sh, sm] = String(startVal).split(':').map(Number);
    const [eh, em] = String(endVal).split(':').map(Number);
    if (!Number.isFinite(sh) || !Number.isFinite(sm) || !Number.isFinite(eh) || !Number.isFinite(em)) {
      return null;
    }
    const startTotal = sh * 60 + sm;
    let endTotal = eh * 60 + em;
    if (endTotal < startTotal) {
      endTotal += 24 * 60;
    }
    const pauseMin = Number(pauseMinutes) || 0;
    const diff = (endTotal - startTotal) - pauseMin;
    return diff > 0 ? diff : null;
  }

  return {
    formatMinutesHuman: formatMinutesHuman,
    computeManualMinutes: computeManualMinutes
  };
}));
