import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Badge, Button, Dialog, IconButton, Select, TextField } from '@radix-ui/themes';
import {
  Aperture, ArrowDown, ArrowUpRight, Bookmark, CalendarDays, CalendarPlus, Cloud, CloudDrizzle, MapPin,
  RefreshCw, Sparkles, Sun, Sunrise, Sunset, Trash2, UserRound, Wind,
} from 'lucide-react';
import {
  cities, explainSlot, fetchForecast, formatDay, formatTime, getDateKey, getDays, makeDemoForecast, styles,
} from './forecast.js';
import { downloadCalendarEvent } from './calendar.js';
import { closeProfile, createPlan, openProfile, ProfileChangedError, readStore, removePlan, STORAGE_KEY } from './storage.js';

function useForecast(city, mode, requestId) {
  const request = city.id + ':' + requestId;
  const [result, setResult] = useState(null);

  useEffect(() => {
    if (mode === 'demo') return;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort('timeout'), 8000);
    async function load() {
      try {
        const data = await fetchForecast(city, controller.signal);
        setResult({ request, data });
      } catch {
        if (controller.signal.reason !== 'changed') setResult({ request, error: true });
      } finally {
        clearTimeout(timeout);
      }
    }
    load();
    return () => {
      clearTimeout(timeout);
      controller.abort('changed');
    };
  }, [city, mode, request]);

  return result?.request === request ? result : null;
}

function SlotHero({ day, slot, city, mode, saved, onSave, state }) {
  const isBest = slot && slot.start === day?.best?.start;
  return (
      <section className="hero" aria-label="Выбранное окно">
      <div className="sky" aria-hidden="true">
        <div className="sun-halo" />
        <div className="sun-disc" />
        <div className="hills-back" />
        <div className="hills-front" />
      </div>
      <div className="hero-copy">
        <div className="hero-kicker">
          <Sparkles size={16} aria-hidden="true" />
          {slot ? (isBest ? 'Лучшее окно дня' : 'Выбранное окно') : 'Планировщик фотопрогулок'}
        </div>
        {slot ? (
          <>
            <h2 className="hero-time">{formatTime(slot.start, city.zone)} <span>–</span> {formatTime(slot.end, city.zone)}</h2>
            <p className="hero-description">{explainSlot(slot, mode)} <span>·</span> {formatDay(slot.start, city.zone)}</p>
            <div className="weather" aria-label="Прогноз на выбранное время">
              <span><Cloud size={16} aria-hidden="true" /> Облачность {slot.weather.clouds}%</span>
              <span><CloudDrizzle size={16} aria-hidden="true" /> Осадки {slot.weather.rain}%</span>
              <span><Wind size={16} aria-hidden="true" /> Ветер {slot.weather.wind.toLocaleString('ru-RU', { maximumFractionDigits: 1 })} м/с</span>
            </div>
            <Button className="hero-save" size="3" onClick={onSave} disabled={saved}>
              <Bookmark size={16} aria-hidden="true" /> {saved ? 'Окно сохранено' : 'Сохранить окно'}
            </Button>
          </>
        ) : (
          <>
            <h2 className="hero-empty">{state.title}</h2>
            <p className="hero-description" role="status">{state.message}</p>
          </>
        )}
      </div>
      {day && (
        <div className="sun-times" aria-label="Восход и закат">
          <span title="Восход"><Sunrise size={15} aria-hidden="true" /><span className="screen-reader">Восход </span>{formatTime(day.sunrise, city.zone)}</span>
          <span title="Закат"><Sunset size={15} aria-hidden="true" /><span className="screen-reader">Закат </span>{formatTime(day.sunset, city.zone)}</span>
        </div>
      )}
    </section>
  );
}

function DayPicker({ days, day, city, now, onDate }) {
  const todayKey = getDateKey(now, city.zone);
  const tomorrowKey = getDateKey(now + 86400, city.zone);
  if (!days.length) return null;
  return (
    <div className="day-picker" role="group" aria-label="Дни прогноза">
      {days.map((item) => {
        const label = item.id === todayKey ? 'Сегодня' : item.id === tomorrowKey ? 'Завтра' : formatDay(item.sunrise, city.zone);
        return (
          <button type="button" className="day-button" key={item.id} onClick={() => onDate(item.id)}
            aria-pressed={item.id === day?.id} title={formatDay(item.sunrise, city.zone)}>
            <CalendarDays size={15} aria-hidden="true" />{label}
          </button>
        );
      })}
    </div>
  );
}

function Timeline({ day, slot, city, mode, onSlot }) {
  return (
    <section className="panel timeline" aria-labelledby="timeline-heading">
      <div className="panel-heading">
        <h2 id="timeline-heading">Шкала света</h2>
        {slot && <Badge className="score" size="2" variant="soft" color="green" radius="full">{slot.score} из 100</Badge>}
      </div>
      <p className="chart-hint">{styles[mode].hint}. Нажмите на столбец, чтобы посмотреть условия.</p>
      {day ? (
        <>
          <div className="chart-scroll">
            <div className="chart-inner" style={{ '--chart-min': day.slots.length * 17 + 'px' }}>
              <div className="bars" role="group" aria-label="Интервалы времени">
                {day.slots.map((item) => {
                  const selected = item.start === slot?.start;
                  const time = formatTime(item.start, city.zone) + ' – ' + formatTime(item.end, city.zone);
                  const label = item.available ? time + ', ' + item.score + ' из 100' : time + ', недоступно';
                  return (
                    <button type="button" key={item.start}
                      className={item.score >= 72 && item.available ? 'bar bar-high' : 'bar'}
                      title={label} aria-label={label} aria-pressed={selected} disabled={!item.available}
                      onClick={() => onSlot(item.start)}>
                      <span style={{ '--bar-height': (Math.max(6, item.score ?? 0)) + '%' }} />
                    </button>
                  );
                })}
              </div>
              <div className="axis" aria-hidden="true">
                <span>{formatTime(day.sunrise, city.zone)}</span>
                <span>{formatTime(Math.round((day.sunrise + day.sunset) / 120) * 60, city.zone)}</span>
                <span>{formatTime(day.sunset, city.zone)}</span>
              </div>
            </div>
          </div>
          <div className="chart-caption">
            <span><i aria-hidden="true" /> Чем выше столбец, тем лучше условия</span>
          </div>
        </>
      ) : <p className="timeline-placeholder">Здесь появятся интервалы на три ближайших дня.</p>}
    </section>
  );
}

function Plans({ profile, onRemove }) {
  const plans = profile?.plans ?? [];
  return (
    <section className="panel plans" id="plans" aria-labelledby="plans-heading">
      <div className="panel-heading">
        <h2 id="plans-heading">Планы съёмок</h2>
        <Badge color="gray" variant="soft" radius="full">{plans.length}</Badge>
      </div>
      {plans.length ? (
        <ul className="plan-list">
          {plans.map((plan) => {
            const city = cities.find((item) => item.id === plan.cityId);
            if (!city) return null;
            return (
              <li className="plan" key={plan.id}>
                <div>
                  <span className="plan-date">{city.name} · {formatDay(plan.start, city.zone)}</span>
                  <strong>{formatTime(plan.start, city.zone)} – {formatTime(plan.end, city.zone)}</strong>
                  {plan.note && <span className="plan-note">{plan.note}</span>}
                  {plan.source === 'demo' && <Badge color="gray" variant="soft">Демоданные</Badge>}
                </div>
                <div className="plan-actions">
                  <IconButton title="Скачать файл календаря (.ics)"
                    aria-label={'Скачать файл календаря для плана на ' + formatTime(plan.start, city.zone)}
                    onClick={() => downloadCalendarEvent(plan, city)} variant="soft" color="green">
                    <CalendarPlus size={16} aria-hidden="true" />
                  </IconButton>
                  <IconButton title="Удалить план" aria-label={'Удалить план ' + formatTime(plan.start, city.zone)}
                    onClick={() => onRemove(plan.id)} variant="soft" color="gray">
                    <Trash2 size={16} aria-hidden="true" />
                  </IconButton>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="empty-plan">
          <Bookmark size={23} aria-hidden="true" />
          <strong>Пока нет планов</strong>
          <p>Выберите время на шкале<br />и сохраните окно для съёмки.</p>
        </div>
      )}
    </section>
  );
}

export function App() {
  const [cityId, setCityId] = useState(cities[0].id);
  const [mode, setMode] = useState('warm');
  const [source, setSource] = useState(() => new URLSearchParams(location.search).has('demo') ? 'demo' : 'live');
  const [requestId, setRequestId] = useState(0);
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  const [pickedDay, setPickedDay] = useState(null);
  const [pickedSlot, setPickedSlot] = useState(null);
  const [store, setStore] = useState(readStore);
  const [dialog, setDialog] = useState(null);
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const [feedback, setFeedback] = useState('');
  const [formError, setFormError] = useState('');
  const [storageError, setStorageError] = useState('');
  const city = cities.find((item) => item.id === cityId);
  const live = useForecast(city, source, requestId);
  const demo = useMemo(() => source === 'demo' ? makeDemoForecast(city, now) : null, [source, city, now]);
  const forecast = source === 'demo' ? demo : live?.data;
  const days = useMemo(() => forecast ? getDays(forecast, city, mode, now) : [], [forecast, city, mode, now]);
  const day = days.find((item) => item.id === pickedDay) ?? days.find((item) => item.best) ?? days[0];
  const slot = day?.slots.find((item) => item.start === pickedSlot && item.available) ?? day?.best;
  const profile = store.profiles.find((item) => item.id === store.activeProfileId);
  const slotId = slot ? city.id + ':' + slot.start + ':' + source : null;
  const saved = profile?.plans.some((plan) => plan.id === slotId);
  const plan = dialog?.plan;
  const cityForPlan = plan && cities.find((item) => item.id === plan.cityId);
  const opener = useRef(null);
  const profileButton = useRef(null);
  const requiresName = dialog?.profileId === null && dialog.kind !== 'profile';
  const unavailable = source === 'live' && live?.error;
  const state = unavailable
    ? { title: 'Нет связи с прогнозом', message: 'Повторите запрос или откройте демонстрационные данные.' }
    : forecast
      ? { title: 'Нет доступных окон', message: 'Выберите другой день или город.' }
      : { title: 'Загружаем прогноз', message: 'Подбираем интервалы по свету и погоде.' };

  useEffect(() => {
    const timer = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 30_000);
    const sync = (event) => {
      if (event.key === STORAGE_KEY || event.key === null) setStore(readStore());
    };
    window.addEventListener('storage', sync);
    return () => {
      clearInterval(timer);
      window.removeEventListener('storage', sync);
    };
  }, []);

  function changeCity(id) {
    setCityId(id);
    setRequestId((current) => current + 1);
    setNow(Math.floor(Date.now() / 1000));
    setPickedDay(null);
    setPickedSlot(null);
  }

  function changeSource(value) {
    setSource(value);
    setRequestId((current) => current + 1);
    setNow(Math.floor(Date.now() / 1000));
    setPickedDay(null);
    setPickedSlot(null);
  }

  function openDialog(kind, trigger) {
    opener.current = trigger;
    setName('');
    setNote('');
    setFormError('');
    const plan = kind === 'save' && slot ? {
      id: slotId,
      cityId: city.id,
      start: slot.start,
      end: slot.end,
      mode,
      source,
      score: slot.score,
    } : null;
    setDialog({ kind, plan, profileId: store.activeProfileId });
  }

  function complete(event) {
    event.preventDefault();
    const cleanName = name.trim().replace(/\s+/gu, ' ');
    if (requiresName && !cleanName) {
      setFormError('Введите имя для демонстрационного профиля.');
      return;
    }
    try {
      const data = plan
        ? createPlan(dialog.profileId, { ...plan, note: note.trim() }, cleanName)
        : openProfile(cleanName);
      setStore(data);
      setDialog(null);
      setFeedback(plan ? 'План сохранён' : 'Вы вошли в демопрофиль');
      setStorageError('');
    } catch (error) {
      if (error instanceof ProfileChangedError) showProfileChange();
      else setFormError('Браузер заблокировал сохранение. Проверьте настройки хранилища.');
    }
  }

  function showProfileChange() {
    setStore(readStore());
    setDialog(null);
    setFeedback('');
    setStorageError('Демопрофиль сменился в другой вкладке. Повторите действие.');
  }

  function changeStorage(change, message) {
    try {
      setStore(change());
      setStorageError('');
      setFeedback(message);
    } catch (error) {
      if (error instanceof ProfileChangedError) showProfileChange();
      else {
        setStorageError('Браузер заблокировал сохранение. Проверьте настройки хранилища.');
        setFeedback('');
      }
    }
  }

  return (
    <>
      <div className="sky-masthead">
        <header className="top">
          <div className="frame top-inner">
            <span className="wordmark"><span className="logo"><Aperture size={21} aria-hidden="true" /></span>Поймать свет</span>
            <div className="header-actions">
              <a className="plans-link" href="#plans">Мои планы</a>
              <Button ref={profileButton} className="profile-button" variant="soft" color="gray"
                onClick={(event) => openDialog(profile ? 'profile' : 'login', event.currentTarget)}>
                <UserRound size={16} aria-hidden="true" /><span>{profile?.name ?? 'Войти'}</span>
              </Button>
            </div>
          </div>
        </header>
        <section className="frame intro" aria-labelledby="main-heading">
          <h1 id="main-heading">Поймайте свет<br /><span>в нужный момент.</span></h1>
          <p>Выберите город и найдите время для фотопрогулки<br className="intro-break" /> по солнцу и погоде.</p>
          <div className="planner-controls">
            <Select.Root value={cityId} onValueChange={changeCity}>
              <Select.Trigger aria-label="Город" className="city-select">
                <span className="control-copy"><MapPin size={20} aria-hidden="true" /><span><small>Город</small>{city.name}</span></span>
              </Select.Trigger>
              <Select.Content position="popper">
                {cities.map((item) => <Select.Item key={item.id} value={item.id}>{item.name}</Select.Item>)}
              </Select.Content>
            </Select.Root>
            <Select.Root value={mode} onValueChange={(value) => { setMode(value); setPickedSlot(null); }}>
              <Select.Trigger aria-label="Тип света" className="mode-select">
                <span className="control-copy"><Sun size={20} aria-hidden="true" /><span><small>Тип света</small>{styles[mode].name}</span></span>
              </Select.Trigger>
              <Select.Content position="popper">
                {Object.entries(styles).map(([id, style]) => <Select.Item value={id} key={id}>{style.name}</Select.Item>)}
              </Select.Content>
            </Select.Root>
            <Button asChild size="3" className="forecast-link"><a href="#forecast">К прогнозу <ArrowDown size={16} aria-hidden="true" /></a></Button>
          </div>
          <DayPicker days={days} day={day} city={city} now={now}
            onDate={(id) => { setPickedDay(id); setPickedSlot(null); }} />
        </section>
      </div>
      <main className="frame content" id="forecast">
        <div className="panels">
          <SlotHero day={day} slot={slot} city={city} mode={mode} state={state} saved={saved}
            onSave={(event) => openDialog('save', event.currentTarget)} />
          <Timeline day={day} slot={slot} mode={mode} city={city} onSlot={setPickedSlot} />
        </div>
        {unavailable && <div className="notice" role="status">
          <span>Не удалось загрузить данные Open-Meteo.</span>
          <div>
            <Button variant="outline" color="gray" onClick={() => changeSource('live')}>
              <RefreshCw size={14} aria-hidden="true" /> Повторить
            </Button>
            <Button variant="soft" onClick={() => changeSource('demo')}>Открыть демоданные</Button>
          </div>
        </div>}
        {storageError && <p className="notice" role="alert">{storageError}</p>}
        <Plans profile={profile} onRemove={(id) => changeStorage(() => removePlan(profile.id, id), 'План удалён')} />
        <footer className="footer">
          <div className="source-label">
            {source === 'demo' ? (
              <><Badge variant="soft" color="amber">Демоданные</Badge><span>Погода смоделирована</span></>
            ) : (
              <>
                <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Погода: Open-Meteo <ArrowUpRight size={13} aria-hidden="true" /></a>
                <span> · </span>
                <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>
              </>
            )}
          </div>
          <div>
            <button className="source-toggle" type="button" onClick={() => changeSource(source === 'live' ? 'demo' : 'live')}>
              {source === 'live' ? 'Переключиться на демоданные' : 'Подключить живой прогноз'}
            </button>
          </div>
        </footer>
        {feedback && <div className="feedback" role="status" onAnimationEnd={() => setFeedback('')}>{feedback}</div>}
      </main>
      <Dialog.Root open={Boolean(dialog)} onOpenChange={(open) => { if (!open) setDialog(null); }}>
        <Dialog.Content className="modal" maxWidth="430px" onCloseAutoFocus={(event) => {
          event.preventDefault();
          const button = opener.current;
          if (button?.isConnected && !button.disabled) button.focus();
          else profileButton.current?.focus();
        }}>
          <Dialog.Title>{plan ? 'Сохранить окно' : dialog?.kind === 'profile' ? 'Демопрофиль' : 'Войти в демопрофиль'}</Dialog.Title>
          {dialog?.kind === 'profile' ? (
            <>
              <Dialog.Description>{profile?.name}. Планы привязаны к этому имени в текущем браузере.</Dialog.Description>
              <div className="modal-actions">
                <Dialog.Close><Button variant="soft" color="gray">Закрыть</Button></Dialog.Close>
                <Button onClick={() => {
                  changeStorage(() => closeProfile(dialog.profileId), 'Вы вышли из демопрофиля');
                  setDialog(null);
                }}>Выйти</Button>
              </div>
            </>
          ) : (
            <>
              <Dialog.Description>
                {plan && cityForPlan
                  ? cityForPlan.name + ' · ' + formatDay(plan.start, cityForPlan.zone) + ' · ' +
                    formatTime(plan.start, cityForPlan.zone) + ' – ' + formatTime(plan.end, cityForPlan.zone)
                  : 'Введите вымышленное имя, чтобы открыть список планов в этом браузере.'}
              </Dialog.Description>
              <form className="modal-form" onSubmit={complete}>
                {requiresName && <label>
                  Имя для демовхода
                  <TextField.Root value={name} onChange={(event) => setName(event.target.value)} placeholder="Например, Фотограф"
                    maxLength={36} required autoComplete="off" />
                  <small>В этом браузере список доступен по имени. Используйте вымышленные данные.</small>
                </label>}
                {plan && <label>
                  Место или заметка <small>(необязательно)</small>
                  <TextField.Root value={note} onChange={(event) => setNote(event.target.value)}
                    placeholder="Например, мост у парка" maxLength={100} autoComplete="off" />
                </label>}
                {formError && <p role="alert" className="form-error">{formError}</p>}
                <div className="modal-actions">
                  <Dialog.Close><Button type="button" variant="soft" color="gray">Отмена</Button></Dialog.Close>
                  <Button type="submit">{plan ? (requiresName ? 'Войти и сохранить' : 'Сохранить план') : 'Войти'}</Button>
                </div>
              </form>
            </>
          )}
        </Dialog.Content>
      </Dialog.Root>
    </>
  );
}
