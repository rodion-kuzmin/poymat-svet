import SunCalc from 'suncalc';

const HOUR = 3600;
const HALF_HOUR = HOUR / 2;

export const cities = [
  { id: 'moscow', name: 'Москва', lat: 55.7558, lon: 37.6176, zone: 'Europe/Moscow', offset: 3 },
  { id: 'petersburg', name: 'Санкт-Петербург', lat: 59.9387, lon: 30.3149, zone: 'Europe/Moscow', offset: 3 },
  { id: 'kazan', name: 'Казань', lat: 55.7961, lon: 49.1064, zone: 'Europe/Moscow', offset: 3 },
  { id: 'yekaterinburg', name: 'Екатеринбург', lat: 56.8389, lon: 60.6057, zone: 'Asia/Yekaterinburg', offset: 5 },
];

export const styles = {
  warm: { name: 'Тёплый свет', hint: 'Низкое солнце и меньше облаков' },
  soft: { name: 'Мягкий свет', hint: 'Облачность для рассеянного света' },
};

export function getDateKey(seconds, zone) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: zone, dateStyle: 'short' }).format(seconds * 1000);
}

export function formatTime(seconds, zone) {
  return new Intl.DateTimeFormat('ru-RU', {
    timeZone: zone, hour: '2-digit', minute: '2-digit',
  }).format(seconds * 1000);
}

export function formatDay(seconds, zone) {
  return new Intl.DateTimeFormat('ru-RU', { timeZone: zone, day: 'numeric', month: 'long' }).format(seconds * 1000);
}

export async function fetchForecast(city, signal) {
  const params = new URLSearchParams({
    latitude: city.lat,
    longitude: city.lon,
    timezone: city.zone,
    timeformat: 'unixtime',
    wind_speed_unit: 'ms',
    forecast_days: '3',
    hourly: 'cloud_cover,precipitation_probability,wind_speed_10m',
    daily: 'sunrise,sunset',
  });
  const result = await fetch('https://api.open-meteo.com/v1/forecast?' + params, { signal, credentials: 'omit', redirect: 'error' });
  if (!result.ok) throw new Error('Сервис прогноза недоступен');
  const data = await result.json();
  const hourTimes = data?.hourly?.time;
  const sunriseTimes = data?.daily?.sunrise;
  const sunsetTimes = data?.daily?.sunset;
  if (!Array.isArray(hourTimes) || !hourTimes.length || hourTimes.length > 72
    || !Array.isArray(sunriseTimes) || !sunriseTimes.length || sunriseTimes.length > 3
    || !Array.isArray(sunsetTimes) || sunsetTimes.length !== sunriseTimes.length) {
    throw new Error('Сервис вернул неполный прогноз');
  }

  return {
    days: sunriseTimes.map((sunrise, index) => ({ sunrise, sunset: sunsetTimes[index] })),
    hours: hourTimes.map((time, index) => ({
      time,
      clouds: data.hourly.cloud_cover?.[index],
      rain: data.hourly.precipitation_probability?.[index],
      wind: data.hourly.wind_speed_10m?.[index],
    })),
  };
}

export function makeDemoForecast(city, now) {
  const offset = city.offset * HOUR;
  const midnight = Math.floor((now + offset) / 86400) * 86400 - offset;
  const days = Array.from({ length: 3 }, (_, day) => {
    const localNoon = midnight + day * 86400 + 12 * HOUR;
    const sun = SunCalc.getTimes(new Date(localNoon * 1000), city.lat, city.lon);
    return { sunrise: Math.round(+sun.sunrise / 1000), sunset: Math.round(+sun.sunset / 1000) };
  });
  const hours = Array.from({ length: 72 }, (_, index) => ({
    time: midnight + index * HOUR,
    clouds: Math.round(50 + 34 * Math.sin(index / 4)),
    rain: Math.round(14 + 12 * Math.cos(index / 4)),
    wind: Math.round(25 + 9 * Math.sin(index / 5)) / 10,
  }));
  return { days, hours };
}

function clamp(value) {
  return Math.min(1, Math.max(0, value));
}

function suitability(mode, elevation, weather) {
  const lowSun = clamp(1 - Math.abs(elevation - 4) / 17);
  const clearSky = clamp(1 - weather.clouds / 100);
  const overcast = clamp(1 - Math.abs(weather.clouds - 82) / 75);
  const dry = clamp(1 - weather.rain / 100);
  const daylight = clamp(elevation / 10);
  const score = mode === 'warm'
    ? 0.53 * lowSun + 0.27 * clearSky + 0.20 * dry
    : 0.52 * overcast + 0.29 * dry + 0.19 * daylight;
  return Math.round(weather.rain >= 55 ? Math.min(score * 100, 39) : score * 100);
}

export function getDays(forecast, city, mode, now) {
  const hours = new Map(forecast.hours.map((hour) => [hour.time, hour]));
  return forecast.days.filter(({ sunrise, sunset }) =>
    Number.isSafeInteger(sunrise) && Number.isSafeInteger(sunset)
    && sunrise >= 0 && sunset < 253402300800 && sunset > sunrise && sunset - sunrise <= 86400,
  ).map(({ sunrise, sunset }) => {
    const slots = [];
    for (let tick = Math.floor(sunrise / HALF_HOUR) * HALF_HOUR; tick < sunset; tick += HALF_HOUR) {
      const start = Math.max(sunrise, tick);
      const end = Math.min(sunset, tick + HALF_HOUR);
      if (end - start < 600) continue;
      const middle = (start + end) / 2;
      const weather = hours.get(Math.floor(middle / HOUR) * HOUR);
      const valid = Boolean(weather && [weather.clouds, weather.rain, weather.wind].every(Number.isFinite)
        && weather.clouds >= 0 && weather.clouds <= 100 && weather.rain >= 0 && weather.rain <= 100 && weather.wind >= 0);
      const altitude = SunCalc.getPosition(new Date(middle * 1000), city.lat, city.lon).altitude;
      const elevation = Math.round(altitude * 180 / Math.PI);
      const score = valid ? suitability(mode, elevation, weather) : null;
      slots.push({ start, end, weather, elevation, score, available: start >= now && valid });
    }
    const available = slots.filter((slot) => slot.available);
    const best = available.reduce((winner, slot) => !winner || slot.score > winner.score ? slot : winner, null);
    return { id: getDateKey(sunrise, city.zone), sunrise, sunset, slots, best };
  });
}

export function explainSlot(slot, mode) {
  if (slot.weather.rain >= 55) return 'Высокая вероятность осадков';
  if (mode === 'warm' && slot.elevation <= 9 && slot.weather.clouds <= 50) return 'Низкое солнце и открытое небо';
  if (mode === 'warm' && slot.elevation <= 9) return 'Низкое солнце, часть света закроют облака';
  if (mode === 'warm') return 'Солнце выше над горизонтом';
  if (slot.weather.clouds >= 60) return 'Облака рассеивают прямой свет';
  return 'Переменная облачность, возможны резкие тени';
}
