import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const closingUtils = require('../../web/modules/closing-utils.js');

// 1. calculateMonthLastDayDate
assert.equal(closingUtils.calculateMonthLastDayDate('2026-10'), '2026-10-31');
assert.equal(closingUtils.calculateMonthLastDayDate('2026-11'), '2026-11-30');
assert.equal(closingUtils.calculateMonthLastDayDate('2026-02'), '2026-02-28');
assert.equal(closingUtils.calculateMonthLastDayDate('2024-02'), '2024-02-29');

// 2. getClosingDateDetails — padrão (último dia do mês)
const fixedNow = new Date(2026, 9, 31, 14, 5); // 31/10/2026 14:05
const std = closingUtils.getClosingDateDetails('2026-10', '', 'Banca Silva', fixedNow);
assert.equal(std.year, 2026);
assert.equal(std.month, 10);
assert.equal(std.monthName, 'Outubro');
assert.equal(std.lastDay, 31);
assert.equal(std.defaultLastDay, 31);
assert.equal(std.isCustomCutoff, false);
assert.equal(std.formattedClosingDate, '31/10/2026');
assert.equal(std.cutoffIso, '2026-10-31');
assert.equal(std.competenceLabel, 'Outubro de 2026');
assert.equal(std.generationTimestamp, '31/10/2026 às 14:05');
assert.equal(std.officeName, 'Banca Silva');

// 3. getClosingDateDetails — corte customizado
const custom = closingUtils.getClosingDateDetails('2026-10', '2026-10-20', '', fixedNow);
assert.equal(custom.isCustomCutoff, true);
assert.equal(custom.lastDay, 20);
assert.equal(custom.formattedClosingDate, '20/10/2026');
assert.equal(custom.cutoffIso, '2026-10-20');
assert.equal(custom.officeName, 'Escritório de Advocacia');

console.log('OK: closing-utils unit tests passed (3 suites)');
