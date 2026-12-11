import test from 'node:test';
import assert from 'node:assert/strict';
import { closeProfile, createPlan, openProfile, ProfileChangedError, readStore, removePlan, STORAGE_KEY } from '../../src/storage.js';

const plan = {
  id: 'moscow:1797082200:demo', cityId: 'moscow', start: 1797082200, end: 1797084000,
  mode: 'warm', source: 'demo', score: 84, note: 'Мост у парка',
};

function useStorage() {
  const data = new Map();
  globalThis.localStorage = {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
  };
  return data;
}

test('сохраняет в нужном профиле, не плодит дубликаты и восстанавливает список', () => {
  useStorage();
  const { activeProfileId } = createPlan(null, plan, 'Фотограф А');
  createPlan(activeProfileId, { ...plan, note: 'Не замещает оригинал' });
  closeProfile(activeProfileId);
  const second = openProfile('Фотограф Б');
  assert.deepEqual(second.profiles.find(({ id }) => id === second.activeProfileId).plans, []);
  closeProfile(second.activeProfileId);
  openProfile('фотограф а');
  assert.deepEqual(readStore().profiles.find(({ id }) => id === activeProfileId).plans, [plan]);
  removePlan(activeProfileId, plan.id);
  assert.deepEqual(readStore().profiles.find(({ id }) => id === activeProfileId).plans, []);
});

test('сохраняет считываемые планы ИДЗ1, пропуская отдельные повреждённые записи', () => {
  const data = useStorage();
  data.set(STORAGE_KEY, JSON.stringify({
    activeProfileId: 'фотограф',
    profiles: [{ id: 'фотограф', name: 'Фотограф', plans: [null, plan, { ...plan, end: 'завтра' }] }],
  }));
  assert.deepEqual(readStore().profiles[0].plans, [plan]);
  data.set(STORAGE_KEY, '{');
  assert.deepEqual(readStore(), { activeProfileId: null, profiles: [] });
});

test('сбой записи при первом сохранении не оставляет пустого открытого профиля', () => {
  const data = useStorage();
  globalThis.localStorage.setItem = () => { throw new Error('Storage quota'); };
  assert.throws(() => createPlan(null, plan, 'Фотограф А'), /Storage quota/);
  assert.equal(data.size, 0);
  assert.equal(readStore().activeProfileId, null);
});

test('сохранение со старой вкладки не меняет другой демопрофиль', () => {
  useStorage();
  const first = openProfile('Фотограф А');
  closeProfile(first.activeProfileId);
  const second = openProfile('Фотограф Б');
  assert.throws(() => createPlan(first.activeProfileId, plan), ProfileChangedError);
  assert.deepEqual(readStore(), second);
});
