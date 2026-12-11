import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

const forecastApi = 'https://api.open-meteo.com/v1/forecast?**';
const plans = (page) => page.getByRole('region', { name: 'Планы съёмок' });
const nameField = (page) => page.getByRole('textbox', { name: /Имя для демовхода/ });
const noteField = (page) => page.getByRole('textbox', { name: /Место или заметка/ });

async function openProfile(page, name) {
  await page.getByRole('button', { name: 'Войти', exact: true }).click();
  await nameField(page).fill(name);
  await page.getByRole('dialog').getByRole('button', { name: 'Войти', exact: true }).click();
}

async function closeProfile(page, name) {
  await page.getByRole('button', { name, exact: true }).click();
  await page.getByRole('button', { name: 'Выйти', exact: true }).click();
}

async function saveWindow(page, note, profileName) {
  await page.getByRole('button', { name: 'Сохранить окно' }).click();
  if (profileName) await nameField(page).fill(profileName);
  await noteField(page).fill(note);
  await page.getByRole('button', { name: profileName ? 'Войти и сохранить' : 'Сохранить план' }).click();
}

test('сравнивает интервалы и сохраняет план после обновления @smoke', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => {
    globalThis.policyViolations = [];
    document.addEventListener('securitypolicyviolation', (event) => {
      globalThis.policyViolations.push(event.violatedDirective);
    });
  });
  const response = await page.goto('./?demo=1');
  expect(response?.ok()).toBe(true);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Поймайте свет/);
  await expect(page.getByText('Погода смоделирована')).toBeVisible();
  await page.getByRole('combobox', { name: 'Город' }).click();
  await page.getByRole('option', { name: 'Казань' }).click();
  await page.getByRole('button', { name: 'Завтра', exact: true }).click();
  await page.getByRole('combobox', { name: 'Тип света' }).click();
  await page.getByRole('option', { name: 'Мягкий свет' }).click();
  const bars = page.getByRole('group', { name: 'Интервалы времени' });
  const chosen = bars.getByRole('button', { pressed: false, disabled: false }).first();
  const time = (await chosen.getAttribute('aria-label')).split(',')[0];
  await chosen.click();
  await expect(page.getByRole('region', { name: 'Выбранное окно' }).getByRole('heading')).toHaveText(time);
  await saveWindow(page, 'Мост у парка', 'Фотограф А');
  await expect(plans(page).getByRole('listitem')).toHaveCount(1);
  await expect(plans(page).getByText(time, { exact: true })).toBeVisible();
  await expect(plans(page).getByText(/Казань/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Окно сохранено' })).toBeDisabled();
  expect(await page.evaluate(() => globalThis.policyViolations)).toEqual([]);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Фотограф А' })).toBeVisible();
  await expect(plans(page).getByText('Мост у парка')).toBeVisible();
  expect(errors).toEqual([]);
});

test('при сбое прогноза предлагает повтор и подключает маркированные демоданные', async ({ page }) => {
  let requests = 0;
  await page.route(forecastApi, async (route) => {
    requests += 1;
    await route.fulfill({ status: 503, headers: { 'access-control-allow-origin': '*' }, body: 'Unavailable' });
  });
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'Нет связи с прогнозом' })).toBeVisible();
  await page.getByRole('button', { name: 'Повторить' }).click();
  await expect.poll(() => requests).toBe(2);
  await page.getByRole('button', { name: 'Открыть демоданные' }).click();
  await expect(page.getByText('Погода смоделирована')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Сохранить окно' })).toBeEnabled();
});

test('второй демопрофиль не видит план первого и скачивается корректный .ics', async ({ page }) => {
  await page.goto('./?demo=1');
  await page.getByRole('button', { name: 'Завтра', exact: true }).click();
  await saveWindow(page, 'Мост, берег; фото', 'Фотограф А');
  await closeProfile(page, 'Фотограф А');
  await openProfile(page, 'Фотограф Б');
  await expect(plans(page).getByText('Пока нет планов')).toBeVisible();
  await expect(plans(page).getByText('Мост, берег; фото')).toHaveCount(0);
  await closeProfile(page, 'Фотограф Б');
  await openProfile(page, 'Фотограф А');
  const downloadPromise = page.waitForEvent('download');
  await plans(page).getByRole('button', { name: /Скачать файл календаря/ }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^poymat-svet-moscow-\d+\.ics$/);
  const result = await readFile(await download.path(), 'utf8');
  expect(result).toContain('LOCATION:Москва\r\n');
  expect(result).toContain('DESCRIPTION:Мост\\, берег\\; фото\r\n');
  expect(result).toMatch(/DTSTART:\d{8}T\d{6}Z/);
  await plans(page).getByRole('button', { name: /Удалить план/ }).click();
  await page.reload();
  await expect(plans(page).getByText('Пока нет планов')).toBeVisible();
});

test('пустое имя не создаёт профиль, а отказ записи можно исправить повтором', async ({ page }) => {
  await page.addInitScript(() => {
    const save = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'poymat-svet:v1' && sessionStorage.getItem('failWrites') === 'true') {
        throw new DOMException('Storage unavailable', 'QuotaExceededError');
      }
      return save.call(this, key, value);
    };
  });
  await page.goto('./?demo=1');
  await saveWindow(page, 'Тестовый маршрут', '   ');
  await expect(page.getByRole('alert')).toHaveText(/Введите имя/);
  await page.evaluate(() => sessionStorage.setItem('failWrites', 'true'));
  await nameField(page).fill('Фотограф А');
  await page.getByRole('button', { name: 'Войти и сохранить' }).click();
  await expect(page.getByRole('alert')).toHaveText(/Браузер заблокировал сохранение/);
  expect(await page.evaluate(() => localStorage.getItem('poymat-svet:v1'))).toBeNull();
  await page.evaluate(() => sessionStorage.removeItem('failWrites'));
  await page.getByRole('button', { name: 'Войти и сохранить' }).click();
  await expect(plans(page).getByText('Тестовый маршрут')).toBeVisible();
});
