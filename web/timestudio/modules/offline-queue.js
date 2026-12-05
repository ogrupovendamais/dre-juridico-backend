(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.TS_OfflineQueue = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const QUEUE_STORAGE_KEY = 'timestudio_queue';

  function readQueue(storage) {
    try {
      const raw = storage ? storage.getItem(QUEUE_STORAGE_KEY) : null;
      const parsed = JSON.parse(raw || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }

  function writeQueue(storage, q) {
    if (!storage) return;
    storage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(q));
  }

  function enqueueEntry(storage, entry) {
    const q = readQueue(storage);
    q.push(entry);
    writeQueue(storage, q);
    return q;
  }

  return {
    QUEUE_STORAGE_KEY: QUEUE_STORAGE_KEY,
    readQueue: readQueue,
    writeQueue: writeQueue,
    enqueueEntry: enqueueEntry
  };
}));
