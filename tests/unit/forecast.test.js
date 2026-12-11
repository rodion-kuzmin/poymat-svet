import test from 'node:test';
import assert from 'node:assert/strict';
import { cities, getDays } from '../../src/forecast.js';

const city = cities[0];
const sunrise = Date.parse('2026-06-11T09:00:00Z') / 1000;
const sunset = sunrise + 7200;
const weather = { clouds: 82, rain: 0, wind: 2 };

function dayWith(hours, now = sunrise) {
  return getDays({ days: [{ sunrise, sunset }], hours }, city, 'soft', now)[0];
}

test('выбирает наиболее подходящее будущее окно, а при равенстве — более раннее', () => {
  const good = { time: sunrise, ...weather };
  const poor = { time: sunrise + 3600, ...weather, rain: 55 };
  const day = dayWith([good, poor]);
  assert.equal(day.best.start, sunrise);
  assert.equal(day.best.score, 100);
  assert.equal(day.slots.at(-1).score, 39);
  assert.equal(dayWith([good, poor], sunrise + 1).best.start, sunrise + 1800);
});

test('прошедшие окна и часы с неполной погодой недоступны для сохранения', () => {
  const day = dayWith([{ time: sunrise, ...weather }, { time: sunrise + 3600, ...weather, rain: null }], sunrise + 3600);
  assert.equal(day.best, null);
  assert.ok(day.slots.every((slot) => !slot.available));
  assert.equal(day.slots.at(-1).score, null);
});

test('отбрасывает расписание с аномальной продолжительностью дня', () => {
  assert.deepEqual(getDays({ days: [{ sunrise, sunset: sunrise + 3 * 86400 }], hours: [] }, city, 'warm', sunrise), []);
});
