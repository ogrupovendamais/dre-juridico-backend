(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.TS_TimerCore = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const TIMER_STORAGE_KEY = 'timestudio_timer';

  function defaultTimerState() {
    return {
      state: 'stopped',
      contractId: '',
      description: '',
      startedAt: 0,
      accumulatedMs: 0,
      lastReminderMinute: 0
    };
  }

  function readTimerState(storage) {
    try {
      const raw = storage ? storage.getItem(TIMER_STORAGE_KEY) : null;
      return JSON.parse(raw || 'null') || defaultTimerState();
    } catch (e) {
      return defaultTimerState();
    }
  }

  function writeTimerState(storage, st) {
    if (!storage) return;
    storage.setItem(TIMER_STORAGE_KEY, JSON.stringify(st));
  }

  function formatTime(ms) {
    const totalSecs = Math.floor(ms / 1000);
    const hrs = Math.floor(totalSecs / 3600);
    const mins = Math.floor((totalSecs % 3600) / 60);
    const secs = totalSecs % 60;
    const pad = function (n) { return String(n).padStart(2, '0'); };
    return pad(hrs) + ':' + pad(mins) + ':' + pad(secs);
  }

  function getElapsedMs(st, nowMs) {
    const now = typeof nowMs === 'number' ? nowMs : Date.now();
    if (st && st.state === 'running') {
      return (now - st.startedAt) + st.accumulatedMs;
    }
    return st ? st.accumulatedMs : 0;
  }

  return {
    TIMER_STORAGE_KEY: TIMER_STORAGE_KEY,
    defaultTimerState: defaultTimerState,
    readTimerState: readTimerState,
    writeTimerState: writeTimerState,
    formatTime: formatTime,
    getElapsedMs: getElapsedMs
  };
}));
