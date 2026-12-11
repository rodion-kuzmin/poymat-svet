import test from 'node:test';
import assert from 'node:assert/strict';
import { makeCalendarEvent } from '../../src/calendar.js';

const city = { id: 'kazan', name: 'Казань' };
const start = Date.parse('2026-12-12T10:30:00+03:00') / 1000;
const plan = { start, end: start + 1800, source: 'demo', note: 'Причал, мост; лестница\\вход\r\nСъёмка 📷'.repeat(4) };

test('экспорт передаёт город, время UTC и заметку как текст одного события', () => {
  const file = makeCalendarEvent(plan, city, start - 60);
  assert.ok(file.endsWith('END:VCALENDAR\r\n'));
  assert.ok(file.split('\r\n').every((line) => Buffer.byteLength(line) <= 75));
  const event = file.replace(/\r\n /g, '');
  assert.match(event, /\r\nDTSTART:20261212T073000Z\r\nDTEND:20261212T080000Z\r\n/);
  assert.ok(event.includes('\r\nLOCATION:Казань\r\n'));
  assert.ok(event.includes('\r\nDESCRIPTION:Причал\\, мост\\; лестница\\\\вход\\nСъёмка 📷'));
});
