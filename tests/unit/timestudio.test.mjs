import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const timerCore = require('../../web/timestudio/modules/timer-core.js');
const offlineQueue = require('../../web/timestudio/modules/offline-queue.js');
const manualCalc = require('../../web/timestudio/modules/manual-calc.js');

function makeMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k)
  };
}

// 1. formatTime
assert.equal(timerCore.formatTime(0), '00:00:00');
assert.equal(timerCore.formatTime(65000), '00:01:05');
assert.equal(timerCore.formatTime(3661999), '01:01:01');

// 2. getElapsedMs
assert.equal(timerCore.getElapsedMs({ state: 'stopped', startedAt: 0, accumulatedMs: 0 }, 5000), 0);
assert.equal(timerCore.getElapsedMs({ state: 'paused', startedAt: 1000, accumulatedMs: 4200 }, 9000), 4200);
assert.equal(timerCore.getElapsedMs({ state: 'running', startedAt: 1000, accumulatedMs: 4200 }, 6000), 9200);

// 3. readTimerState / writeTimerState preservando chave exata timestudio_timer
const stg = makeMemoryStorage();
assert.equal(timerCore.readTimerState(stg).state, 'stopped');
stg.setItem('timestudio_timer', '{corrupt');
assert.equal(timerCore.readTimerState(stg).state, 'stopped');
timerCore.writeTimerState(stg, { state: 'running', contractId: 'ct-1', startedAt: 100, accumulatedMs: 500 });
assert.equal(JSON.parse(stg.getItem('timestudio_timer')).contractId, 'ct-1');

// 4. offlineQueue preservando chave exata timestudio_queue
assert.deepEqual(offlineQueue.readQueue(stg), []);
stg.setItem('timestudio_queue', '{bad');
assert.deepEqual(offlineQueue.readQueue(stg), []);
const q = offlineQueue.enqueueEntry(stg, { idempotency_key: 'k1', minutes: 15 });
assert.equal(q.length, 1);
assert.equal(JSON.parse(stg.getItem('timestudio_queue'))[0].idempotency_key, 'k1');

// 5. manualCalc (formatMinutesHuman + computeManualMinutes)
assert.equal(manualCalc.formatMinutesHuman(0), '0 min');
assert.equal(manualCalc.formatMinutesHuman(45), '45 min');
assert.equal(manualCalc.formatMinutesHuman(120), '2h 00min');
assert.equal(manualCalc.formatMinutesHuman(135), '2h 15min');
assert.equal(manualCalc.computeManualMinutes('09:00', '11:30', 30), 120);
assert.equal(manualCalc.computeManualMinutes('23:30', '01:00', 0), 90);
assert.equal(manualCalc.computeManualMinutes('10:00', '10:00', 0), null);

console.log('OK: timestudio unit tests passed (5 suites)');
