import { cities } from './forecast.js';

export const STORAGE_KEY = 'poymat-svet:v1';
export class ProfileChangedError extends Error {}

function emptyStore() {
  return { activeProfileId: null, profiles: [] };
}

function isValidPlan(plan) {
  return cities.some(({ id }) => id === plan?.cityId)
    && Number.isSafeInteger(plan.start) && plan.start >= 0 && plan.start < 253402300800
    && Number.isSafeInteger(plan.end) && plan.end > plan.start && plan.end < 253402300800
    && (plan.mode === 'warm' || plan.mode === 'soft')
    && (plan.source === 'demo' || plan.source === 'live')
    && plan.id === `${plan.cityId}:${plan.start}:${plan.source}`
    && Number.isInteger(plan.score) && plan.score >= 0 && plan.score <= 100
    && typeof plan.note === 'string' && plan.note.length <= 100;
}

export function readStore() {
  try {
    const data = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!Array.isArray(data?.profiles)) return emptyStore();
    const profiles = data.profiles.flatMap((profile) => {
      if (typeof profile?.id !== 'string' || typeof profile.name !== 'string' || !Array.isArray(profile.plans)) return [];
      return [{ id: profile.id, name: profile.name, plans: profile.plans.filter(isValidPlan) }];
    });
    const activeProfileId = profiles.some(({ id }) => id === data.activeProfileId) ? data.activeProfileId : null;
    return { activeProfileId, profiles };
  } catch {
    return emptyStore();
  }
}

function updateStore(expectedProfileId, change) {
  const data = readStore();
  if (data.activeProfileId !== expectedProfileId) throw new ProfileChangedError();
  const updated = change(data);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  return updated;
}

function selectProfile(data, name) {
  const id = name.normalize('NFKC').toLocaleLowerCase('ru-RU');
  return {
    activeProfileId: id,
    profiles: data.profiles.some((profile) => profile.id === id)
      ? data.profiles
      : [...data.profiles, { id, name, plans: [] }],
  };
}

export function openProfile(name) {
  return updateStore(null, (data) => selectProfile(data, name));
}

export function closeProfile(profileId) {
  return updateStore(profileId, (data) => ({ ...data, activeProfileId: null }));
}

function updatePlans(data, change) {
  return {
    ...data,
    profiles: data.profiles.map((profile) =>
      profile.id === data.activeProfileId ? { ...profile, plans: change(profile.plans) } : profile,
    ),
  };
}

export function createPlan(profileId, plan, name) {
  return updateStore(profileId, (data) => {
    const selected = profileId === null ? selectProfile(data, name) : data;
    return updatePlans(selected, (plans) => plans.some(({ id }) => id === plan.id) ? plans : [plan, ...plans]);
  });
}

export function removePlan(profileId, planId) {
  return updateStore(profileId, (data) => updatePlans(data, (plans) => plans.filter(({ id }) => id !== planId)));
}
