export const STORAGE_KEY = 'poymat-svet:v1';

function emptyStore() {
  return { activeProfileId: null, profiles: [] };
}

export function readStore() {
  try {
    const data = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!Array.isArray(data?.profiles)) return emptyStore();
    const profiles = data.profiles.filter((profile) =>
      typeof profile?.id === 'string' && typeof profile.name === 'string' && Array.isArray(profile.plans),
    );
    return { activeProfileId: data.activeProfileId ?? null, profiles };
  } catch {
    return emptyStore();
  }
}

function updateStore(change) {
  const updated = change(readStore());
  localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  return updated;
}

export function openProfile(name) {
  const id = name.normalize('NFKC').toLocaleLowerCase('ru-RU');
  return updateStore((data) => ({
    activeProfileId: id,
    profiles: data.profiles.some((profile) => profile.id === id)
      ? data.profiles
      : [...data.profiles, { id, name, plans: [] }],
  }));
}

export function closeProfile() {
  return updateStore((data) => ({ ...data, activeProfileId: null }));
}

function updatePlans(profileId, change) {
  return updateStore((data) => ({
    ...data,
    profiles: data.profiles.map((profile) =>
      profile.id === profileId ? { ...profile, plans: change(profile.plans) } : profile,
    ),
  }));
}

export function createPlan(profileId, plan) {
  return updatePlans(profileId, (plans) =>
    plans.some(({ id }) => id === plan.id) ? plans : [plan, ...plans],
  );
}

export function removePlan(profileId, planId) {
  return updatePlans(profileId, (plans) => plans.filter(({ id }) => id !== planId));
}
