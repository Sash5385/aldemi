// WeatherInformer — веб-версия. Без сборки: обычные ES-модули.
import { THEMES } from './themes.js';

/* ---------- утилиты ---------- */
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const round = (n) => Math.round(n);
const store = {
  get(k, d) { try { const v = localStorage.getItem('wi_' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('wi_' + k, JSON.stringify(v)); } catch { /* переполнено — не критично */ } },
};
/** Запрос с пределом ожидания: зависшее соединение не должно оставлять вечную загрузку. */
async function getJson(url, signal, timeout = 12000) {
  const c = new AbortController(), stop = () => c.abort();
  const timer = setTimeout(stop, timeout);
  signal?.addEventListener('abort', stop);
  try {
    const r = await fetch(url, { signal: c.signal });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r.json();
  } finally { clearTimeout(timer); signal?.removeEventListener('abort', stop); }
}
const isOffline = (e) => !navigator.onLine || e instanceof TypeError;

/* ---------- погода: коды WMO ---------- */
function wInfo(code, isDay = true) {
  const rain = [51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82];
  const snow = [71, 73, 75, 77, 85, 86];
  const desc = {
    0: 'Ясно', 1: 'Переважно ясно', 2: 'Мінлива хмарність', 3: 'Хмарно', 45: 'Туман', 48: 'Туман',
    51: 'Мряка', 53: 'Мряка', 55: 'Мряка', 56: 'Крижана мряка', 57: 'Крижана мряка',
    61: 'Дощ', 63: 'Дощ', 65: 'Дощ', 66: 'Крижаний дощ', 67: 'Крижаний дощ',
    71: 'Сніг', 73: 'Сніг', 75: 'Сніг', 77: 'Снігова крупа', 80: 'Зливи', 81: 'Зливи', 82: 'Зливи',
    85: 'Снігопад', 86: 'Снігопад', 95: 'Гроза', 96: 'Гроза з градом', 99: 'Гроза з градом',
  }[code] ?? '—';
  if (code === 0) return { desc, icon: isDay ? 'clear_day' : 'bedtime', color: '#FFD060', anim: isDay ? 'a-spin' : 'a-float' };
  if (code === 1 || code === 2) return { desc, icon: isDay ? 'partly_cloudy_day' : 'partly_cloudy_night', color: code === 1 ? '#FFD060' : '#90CAF9', anim: 'a-float' };
  if (code === 3) return { desc, icon: 'cloud', color: '#B0BEC5', anim: 'a-float' };
  if (code === 45 || code === 48) return { desc, icon: 'foggy', color: '#B0BEC5', anim: 'a-float' };
  if (rain.includes(code)) return { desc, icon: 'rainy', color: '#64B5F6', anim: 'a-pulse' };
  if (snow.includes(code)) return { desc, icon: 'weather_snowy', color: '#E0F7FA', anim: 'a-pulse' };
  if (code >= 95) return { desc, icon: 'thunderstorm', color: '#FFB74D', anim: 'a-flash' };
  return { desc, icon: 'air', color: '#80CBC4', anim: '' };
}
// В светлых темах яркие цвета погоды (снег, облака) сливаются с фоном — затемняем.
const isDarkTheme = () => (THEMES.find((t) => t.id === state.theme) || THEMES[0]).dark;
const tone = (c) => (isDarkTheme() ? c : `color-mix(in srgb, ${c} 50%, #000)`);
const windDir = (deg) => ['Пн', 'ПнСх', 'Сх', 'ПдСх', 'Пд', 'ПдЗх', 'Зх', 'ПнЗх'][Math.floor((((deg % 360) + 360) % 360 + 22.5) / 45) % 8];

/*
 * Время. Open-Meteo (timezone=auto) отдаёт местное время локации без зоны: "2026-12-16T13:00".
 * Показываем его как есть: строки не переводим в часовой пояс браузера.
 * «Сейчас» в поясе локации = Date.now() + utc_offset, читаем через getUTC*.
 */
const pad = (n) => String(n).padStart(2, '0');
function localNowKey(offsetSec) {
  const d = new Date(Date.now() + offsetSec * 1000);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:00`;
}
const dateUtc = (ymd) => { const [y, m, d] = ymd.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
const fDow = new Intl.DateTimeFormat('uk', { weekday: 'short', timeZone: 'UTC' });
const fDate = new Intl.DateTimeFormat('uk', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const fFull = new Intl.DateTimeFormat('uk', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const fStamp = new Intl.DateTimeFormat('uk', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const hhmm = (t) => (t ? t.slice(11, 16) : '');
function addDays(ymd, n) { const d = dateUtc(ymd); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
function dayLabel(ymd, today) {
  if (ymd === today) return 'Сьогодні';
  if (ymd === addDays(today, 1)) return 'Завтра';
  return cap(fDow.format(dateUtc(ymd)));
}

/* ---------- состояние ---------- */
// «Люкс» — оформление по умолчанию. Тем, у кого стояла прежняя тема по умолчанию, включаем его один раз.
function startTheme() {
  const saved = store.get('theme', null), seen = store.get('lux', false);
  store.set('lux', true);
  return saved && (seen || saved !== 'DARK') ? saved : 'LUX';
}
const DEFAULT_LOC = { name: 'Київ', lat: 50.4501, lon: 30.5234, gps: false };
const state = {
  tab: location.hash === '#news' ? 'news' : 'weather',
  theme: startTheme(),
  loc: store.get('loc', DEFAULT_LOC),
  weather: store.get('weather', null),
  wLoading: false,
  wMsg: null,
  search: { open: false, q: '', results: [] },
  news: { group: 'topics', feed: 'g_world', items: [], loading: false, notice: null },
};
if (state.weather) state.weather.fromCache = true;

/* ---------- темы ---------- */
const lum = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
/** Акцент светлой темы затемняем, пока текст этим цветом не станет читаемым (контраст 4.5+). */
function readableAccent(t) {
  let c = t.accent;
  for (let k = 0.95; !t.dark && k > 0.2 && Math.min(contrast(c, t.surface), contrast(c, t.background)) < 5.2; k -= 0.05) {
    c = '#' + [1, 3, 5].map((i) => Math.round(parseInt(t.accent.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');
  }
  return c;
}
function applyTheme(id) {
  const t = THEMES.find((x) => x.id === id) || THEMES[0];
  const s = document.documentElement.style;
  s.setProperty('--bg', t.background);
  s.setProperty('--surface', t.surface);
  s.setProperty('--sl', t.surfaceLight);
  s.setProperty('--sd', t.surfaceDark);
  s.setProperty('--accent', readableAccent(t));
  s.setProperty('--text', t.onBackground);
  s.setProperty('--sub', t.onSurface);
  document.documentElement.dataset.theme = t.id;
  document.documentElement.style.colorScheme = t.dark ? 'dark' : 'light';
  $('meta[name=theme-color]').setAttribute('content', t.background);
  state.theme = t.id;
  s.setProperty('--err', t.dark ? '#FF7B7B' : '#B3261E');
  s.setProperty('--warn', tone('#FFB74D'));
  s.setProperty('--rain', tone('#64B5F6'));
  store.set('theme', t.id);
}

/* ---------- погода: данные ---------- */
const FORECAST = 'https://api.open-meteo.com/v1/forecast';
function mapForecast(r, name, lat, lon) {
  const H = r.hourly, D = r.daily, C = r.current;
  return {
    name, lat, lon,
    offset: r.utc_offset_seconds || 0,
    updatedAt: Date.now(),
    current: {
      temp: C.temperature_2m, feels: C.apparent_temperature, humidity: C.relative_humidity_2m,
      wind: C.wind_speed_10m, windDir: C.wind_direction_10m, pressure: C.surface_pressure,
      code: C.weather_code, day: C.is_day === 1,
    },
    hourly: H.time.map((t, i) => ({
      t, temp: H.temperature_2m[i], code: H.weather_code[i],
      pop: H.precipitation_probability?.[i], wind: H.wind_speed_10m?.[i], hum: H.relative_humidity_2m?.[i], uv: H.uv_index?.[i],
      feels: H.apparent_temperature?.[i], pres: H.surface_pressure?.[i],
      day: (H.is_day?.[i] ?? 1) === 1,
    })).filter((h) => h.temp != null),
    daily: D.time.map((d, i) => ({
      d, max: D.temperature_2m_max[i], min: D.temperature_2m_min[i], code: D.weather_code[i],
      sum: D.precipitation_sum?.[i] ?? 0, uv: D.uv_index_max?.[i], sunrise: D.sunrise?.[i] ?? null, sunset: D.sunset?.[i] ?? null,
    })).filter((x) => x.max != null && x.min != null),
  };
}
async function fetchForecast(lat, lon, name) {
  const q = new URLSearchParams({
    latitude: lat, longitude: lon,
    current: 'temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,wind_direction_10m,surface_pressure,weather_code,is_day',
    hourly: 'temperature_2m,weather_code,precipitation_probability,is_day,wind_speed_10m,relative_humidity_2m,uv_index,apparent_temperature,surface_pressure',
    daily: 'temperature_2m_max,temperature_2m_min,weather_code,precipitation_sum,sunrise,sunset,uv_index_max',
    timezone: 'auto', forecast_days: 16, wind_speed_unit: 'ms',
  });
  const load = () => getJson(`${FORECAST}?${q}`);
  const r = await load().catch((e) => { if (isOffline(e)) throw e; return load(); }); // одна повторная попытка
  return mapForecast(r, name, lat, lon);
}
function currentPosition() {
  return new Promise((res) => {
    if (!navigator.geolocation) return res(null);
    navigator.geolocation.getCurrentPosition(
      (p) => res({ lat: p.coords.latitude, lon: p.coords.longitude }),
      (e) => res({ error: e.code === 1 ? 'denied' : 'failed' }),
      { timeout: 10000, maximumAge: 10 * 60 * 1000, enableHighAccuracy: false },
    );
  });
}
async function reverseCity(lat, lon) {
  try {
    const r = await getJson(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=uk`);
    return r.city || r.locality || r.principalSubdivision || 'Поточна локація';
  } catch { return 'Поточна локація'; }
}

const samePlace = (w, l) => Math.abs(w.lat - l.lat) < 0.05 && Math.abs(w.lon - l.lon) < 0.05;
let refreshSeq = 0;
async function refreshWeather() {
  const seq = ++refreshSeq;
  state.wLoading = true;
  // Погоду прежнего города нельзя показывать под именем нового.
  if (state.weather && !samePlace(state.weather, state.loc)) state.weather = null;
  render();
  let { name, lat, lon, gps } = state.loc;
  let notice = null;
  if (gps) {
    const p = await currentPosition();
    if (seq !== refreshSeq) return;
    if (p && !p.error) {
      lat = p.lat; lon = p.lon;
      name = await reverseCity(lat, lon);
    } else {
      if (p?.error === 'denied') { gps = false; state.loc = { ...state.loc, gps }; store.set('loc', state.loc); }
      notice = p?.error === 'denied' ? 'Доступ до геолокації не надано' : `Не вдалося визначити місцезнаходження — показую ${name}`;
    }
  }
  try {
    const w = await fetchForecast(lat, lon, name);
    if (seq !== refreshSeq) return;
    state.weather = w;
    state.loc = { name, lat, lon, gps };
    store.set('weather', w);
    store.set('loc', state.loc);
    state.wMsg = notice;
  } catch (e) {
    if (seq !== refreshSeq) return;
    const c = state.weather;
    const near = c && samePlace(c, { lat, lon });
    if (near) {
      c.fromCache = true;
      state.wMsg = notice || `Немає з'єднання · дані від ${fStamp.format(c.updatedAt)}`;
    } else {
      state.weather = null;
      state.wMsg = isOffline(e) ? "Немає з'єднання з інтернетом" : 'Не вдалося завантажити прогноз';
    }
  }
  state.wLoading = false;
  render();
}

let searchTimer = 0, searchAbort = null;
function setSearch(open) {
  clearTimeout(searchTimer);
  searchAbort?.abort();
  state.search = { open, q: '', results: [], msg: '' };
}
function onSearchInput(q) {
  state.search.q = q;
  clearTimeout(searchTimer);
  searchAbort?.abort();
  if (q.trim().length < 2) { state.search.results = []; state.search.msg = ''; renderResults(); return; }
  searchTimer = setTimeout(async () => {
    const { signal } = (searchAbort = new AbortController());
    try {
      const r = await getJson(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q.trim())}&count=6&language=uk`, signal);
      if (signal.aborted) return;
      state.search.results = r.results || [];
      state.search.msg = state.search.results.length ? '' : 'Нічого не знайдено';
    } catch (e) { if (signal.aborted) return; state.search.results = []; state.search.msg = isOffline(e) ? "Немає з'єднання з інтернетом" : 'Пошук не відповідає, спробуйте ще раз'; }
    renderResults();
  }, 300);
}
function selectCity(i) {
  const r = state.search.results[i];
  if (!r) return;
  state.loc = { name: r.name, lat: r.latitude, lon: r.longitude, gps: false };
  store.set('loc', state.loc);
  setSearch(false);
  refreshWeather();
}

/* ---------- погода: отрисовка ---------- */
function upcomingHours(w, n = 24) {
  const from = localNowKey(w.offset);
  return w.hourly.filter((h) => h.t >= from).slice(0, n);
}
const wIcon = (i, cls = '') => `<img class="wi ${cls}" src="icons/w/${i.icon}.svg" alt="${esc(i.desc)}" title="${esc(i.desc)}" draggable="false">`;
const tile = (icon, value, label, color) => `<div class="tile" style="--c:${tone(color)}"><span aria-hidden="true" class="ms">${icon}</span><b>${esc(value)}</b><small>${esc(label)}</small></div>`;
// Колір за шкалою ВООЗ: низький, помірний, високий, дуже високий, екстремальний.
const uvColor = (uv) => { const v = round(uv); return v < 3 ? '#81C784' : v < 6 ? '#FFD060' : v < 8 ? '#FFB74D' : v < 11 ? '#FF8866' : '#CE93D8'; };
const mmHg = (hpa) => (hpa == null ? '—' : round(hpa * 0.750062));
const val = (v, unit = '') => (v == null ? '—' : round(v) + unit);
const LIKELY = 20; // с какой вероятности (%) осадки видны сразу, без нажатия на час
function hourChip(h, rainRow, back) {
  const i = wInfo(h.code, h.day);
  return `<button class="hour" data-act="hour" data-t="${h.t}" ${back == null ? '' : `data-back="${back}"`} style="--c:${i.color}" aria-label="${hhmm(h.t)}, ${esc(i.desc)}, ${round(h.temp)}°, докладніше">
    <span class="ht">${hhmm(h.t)}</span>
    ${wIcon(i)}
    <span class="t">${round(h.temp)}°</span>
    ${h.wind == null ? '' : `<span class="hx"><i aria-hidden="true" class="ms">air</i>${round(h.wind)} м/с</span>`}
    ${rainRow ? `<span class="hx">${h.pop >= LIKELY ? `<i aria-hidden="true" class="ms">rainy</i>${round(h.pop)}%` : ''}</span>` : ''}
  </button>`;
}

/** Линия температуры под часами: точка i стоит по центру карточки i. */
function tempCurve(hours) {
  const n = hours.length, ts = hours.map((h) => h.temp), lo = Math.min(...ts), hi = Math.max(...ts);
  if (n < 2 || round(hi) - round(lo) < 2) return ''; // ровная погода — линия ничего не сообщает
  const pt = ts.map((t, i) => [i * 100 + 50, 24 + ((hi - t) / (hi - lo)) * 20]);
  const line = pt.map(([x, y], i) => (i ? `C${x - 50} ${pt[i - 1][1].toFixed(1)} ${x - 50} ${y.toFixed(1)} ${x} ${y.toFixed(1)}` : `M0 ${y.toFixed(1)}H${x}`)).join('') + `H${n * 100}`;
  const mark = (t, cls) => `<b class="${cls}" style="left:${((ts.indexOf(t) + 0.5) / n) * 100}%">${round(t)}°</b>`;
  return `<div class="curve" style="grid-column:1/span ${n}" aria-hidden="true"><svg viewBox="0 0 ${n * 100} 68" preserveAspectRatio="none">
    <path class="area" d="${line}V68H0Z"/><path class="line" d="${line}"/></svg>${mark(hi, 'hi')}${mark(lo, 'lo')}</div>`;
}
const hoursStrip = (hours, back) => {
  const rainRow = hours.some((h) => h.pop >= LIKELY);
  const nav = (dir, icon, label) => `<button class="nav" data-act="scroll" data-dir="${dir}" aria-label="${label}"><span aria-hidden="true" class="ms">${icon}</span></button>`;
  const ts = hours.map((h) => h.temp), lo = round(Math.min(...ts)), hi = round(Math.max(...ts));
  return `<div class="hwrap"><div class="title">ПО ГОДИНАХ${hi - lo >= 2 ? `<span class="lohi">${lo}…${hi}°</span>` : ''}<span class="navs">${nav(-1, 'chevron_left', 'Попередні години')}${nav(1, 'chevron_right', 'Наступні години')}</span></div>
    <div class="hours">${hours.map((h) => hourChip(h, rainRow, back)).join('')}${tempCurve(hours)}</div></div>`;
};

const plural = (n) => (n % 10 === 1 && n % 100 !== 11 ? 'ДЕНЬ' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'ДНІ' : 'ДНІВ');
function weatherView() {
  const { loc, weather: w, search: s } = state;
  const btn = (act, icon, label, cls = '', color = 'var(--accent)') =>
    `<button class="circle neu" data-act="${act}" aria-label="${label}" style="color:${color}"><span aria-hidden="true" class="ms ${cls}">${icon}</span></button>`;
  const top = `
    <div class="row top">
      ${btn('search', s.open ? 'close' : 'search', s.open ? 'Закрити пошук' : 'Пошук міста')}
      ${s.open ? '' : btn('gps', 'my_location', 'Геолокація', '', loc.gps ? 'var(--accent)' : 'var(--sub)')}
      <div class="pill neu grow">
        ${s.open
          ? `<input id="q" type="search" autocomplete="off" placeholder="Введіть місто…" value="${esc(s.q)}" aria-label="Місто">`
          : `<span class="city ${loc.name.length > 12 ? 'long' : ''}" title="${esc(loc.name)}">${esc(loc.name)}</span>`}
      </div>
      ${s.open ? '' : btn('refresh', 'refresh', 'Оновити', state.wLoading ? 'a-spin' : '')}
      ${s.open ? '' : btn('settings', 'settings', 'Налаштування')}
    </div>
    <div id="results"></div>
    ${w && state.wMsg ? `<div class="notice bar">${esc(state.wMsg)}</div>` : ''}`;

  if (!w) {
    return top + (state.wMsg && !state.wLoading
      ? `<div class="center"><div><div class="error">${esc(state.wMsg)}</div><button class="link" data-act="refresh">Спробувати ще</button></div></div>`
      : `<div class="center"><div class="spinner"></div></div>`);
  }
  const c = w.current, ci = wInfo(c.code, c.day);
  const today = localNowKey(w.offset).slice(0, 10);
  const hours = upcomingHours(w);
  // В сохранённом прогнозе могут быть уже прошедшие дни.
  const days = w.daily.map((d, i) => ({ ...d, i })).filter((d) => d.d >= today);
  const dLo = Math.min(...days.map((d) => d.min)), dSpan = Math.max(...days.map((d) => d.max)) - dLo || 1;
  const pct = (t) => (((t - dLo) / dSpan) * 100).toFixed(1);
  return top + `
  <div class="stack">
    <section class="hero" style="--c:${ci.color}">
      ${wIcon(ci, 'icon ' + ci.anim)}
      <div>
        <div class="temp">${round(c.temp)}°</div>
        <div style="color:${tone(ci.color)};font-weight:600;font-size:14px">${esc(ci.desc)}</div>
        <div class="muted" style="font-size:12px">Відчувається ${round(c.feels)}°</div>
      </div>
      <div class="tiles">
        ${tile('water_drop', c.humidity + '%', 'Вологість', '#64B5F6')}
        ${tile('air', windDir(c.windDir) + ' ' + round(c.wind), 'Вітер, м/с', '#80CBC4')}
        ${tile('speed', mmHg(c.pressure), 'мм рт. ст.', '#FFB74D')}
        ${tile('light_mode', hours[0]?.uv != null ? round(hours[0].uv) : '—', 'UV-індекс', uvColor(hours[0]?.uv ?? 0))}
      </div>
    </section>
    ${hours.length ? `<section class="neu card">${hoursStrip(hours)}</section>` : ''}
    ${days.length ? `<section class="neu card"><div class="title" style="--bar:#FFB74D">${days.length} ${plural(days.length)}</div><div class="days">
      ${days.map((d) => {
        const di = wInfo(d.code);
        return `<button class="day" data-act="day" data-i="${d.i}">
          <span class="dn">${dayLabel(d.d, today)}<span class="dd">${fDate.format(dateUtc(d.d))}</span></span>
          ${wIcon(di)}
          <span class="grow"><span class="ds muted">${esc(di.desc)}</span>
            ${d.sum > 0 ? `<span class="rain"><i aria-hidden="true" class="ms">rainy</i>${d.sum.toFixed(1)} мм</span>` : ''}</span>
          <span class="range"><span class="muted">${round(d.min)}°</span><i class="scale"><i style="left:${pct(d.min)}%;right:${(100 - pct(d.max)).toFixed(1)}%"></i></i><b>${round(d.max)}°</b></span>
        </button>`;
      }).join('')}</div>
    </section>` : ''}
  </div>`;
}

function renderResults() {
  const el = $('#results');
  if (!el) return;
  const r = state.search.results;
  el.className = state.search.open && (r.length || state.search.msg) ? 'neu results' : '';
  el.innerHTML = !state.search.open ? '' : !r.length && state.search.msg ? `<div class="muted none" role="status">${esc(state.search.msg)}</div>` : r.map((x, i) => {
    const sub = [x.admin1, x.country].filter(Boolean).join(', ');
    return `<button data-act="city" data-i="${i}"><span aria-hidden="true" class="ms" style="color:var(--accent);font-size:16px">location_on</span><span class="ellipsis">${esc(x.name)}${sub ? `<span class="muted">, ${esc(sub)}</span>` : ''}</span></button>`;
  }).join('');
}

/* ---------- новости ---------- */
const FEEDS = {
  topics: [['g_world', 'Світ'], ['g_top', 'Головне'], ['g_ua', 'Україна'], ['g_biz', 'Економіка'], ['g_tech', 'Технології'],
    ['g_sci', 'Наука'], ['g_health', "Здоров'я"], ['g_sport', 'Спорт'], ['g_ent', 'Культура']],
  media: [['m_all', 'Усі медіа'], ['m_0', 'BBC Україна'], ['m_1', 'Суспільне'], ['m_2', 'Українська правда'],
    ['m_3', 'Європейська правда'], ['m_4', 'DW'], ['m_5', 'Укрінформ']],
};
const GROUPS = [['topics', 'Теми'], ['media', 'Медіа']];
const lastFeed = { topics: 'g_world', media: 'm_all' };
const memNews = new Map();
let newsSeq = 0;

function relTime(ms) {
  if (!ms) return '';
  const m = Math.floor((Date.now() - ms) / 60000);
  if (m < 1) return 'щойно';
  if (m < 60) return `${m} хв тому`;
  if (m < 1440) return `${Math.floor(m / 60)} год тому`;
  return fStamp.format(ms);
}

async function loadNews(force = false) {
  const n = state.news, id = n.feed, seq = ++newsSeq;
  const mem = memNews.get(id);
  if (!force && mem && Date.now() - mem.at < 10 * 60 * 1000) {
    Object.assign(n, { items: mem.items, loading: false, notice: null });
    return render();
  }
  if (!n.items.length) {
    const saved = store.get('news_' + id, null);
    if (saved) n.items = saved.items;
  }
  n.loading = true; n.notice = null;
  render();
  try {
    const r = await getJson(`api/news.php?feed=${encodeURIComponent(id)}${force ? `&fresh=${Math.floor(Date.now() / 60000)}` : ''}`, null, 25000);
    if (seq !== newsSeq) return;
    n.items = r.items || [];
    memNews.set(id, { at: Date.now(), items: n.items });
    store.set('news_' + id, { items: n.items.slice(0, 60), updatedAt: r.updatedAt || Date.now() });
  } catch (e) {
    if (seq !== newsSeq) return;
    const saved = store.get('news_' + id, null);
    if (saved && n.items.length) n.notice = `Немає з'єднання · новини від ${fStamp.format(saved.updatedAt)}`;
    else n.notice = isOffline(e) ? "Немає з'єднання з інтернетом" : 'Не вдалося завантажити новини';
  }
  n.loading = false;
  render();
}
function selectFeed(id) {
  const n = state.news;
  if (id === n.feed) return;
  const group = FEEDS.media.some(([f]) => f === id) ? 'media' : 'topics';
  lastFeed[group] = id;
  Object.assign(n, { group, feed: id, items: [], notice: null });
  window.scrollTo(0, 0);
  loadNews();
}

function newsView() {
  const n = state.news, w = state.weather;
  let strip = '<span class="grow muted">Погода завантажується…</span>';
  if (w) {
    const c = w.current, i = wInfo(c.code, c.day), d = w.daily.find((x) => x.d >= localNowKey(w.offset).slice(0, 10));
    strip = `${wIcon(i)}
      <span style="font-size:24px;font-weight:300">${round(c.temp)}°</span>
      <span class="grow"><span class="ellipsis" style="display:block;font-weight:500">${esc(state.loc.name)}</span>
        <span class="ellipsis small" style="display:block;color:${tone(i.color)}">${esc(i.desc)}${d ? ` · ${round(d.min)}…${round(d.max)}°` : ''}</span></span>`;
  }
  const chips = (list, strong, cur, act) => list.map(([id, t]) =>
    `<button class="chip ${strong ? 'strong' : ''} ${id === cur ? 'on' : ''}" data-act="${act}" data-id="${id}">${esc(t)}</button>`).join('');

  let body;
  if (!n.items.length && n.loading) body = '<div class="center"><div class="spinner"></div></div>';
  else if (!n.items.length) body = `<div class="center"><div><div class="${n.notice ? 'error' : 'muted'}">${esc(n.notice || 'Новин поки немає')}</div><button class="link" data-act="news-refresh">Спробувати ще</button></div></div>`;
  else body = `<div class="stack">
      ${n.notice ? `<div class="notice bar">${esc(n.notice)}</div>` : ''}
      ${n.items.map((x) => {
        const meta = [x.source, relTime(x.publishedAt)].filter(Boolean).join(' · ');
        const img = x.imageUrl && x.imageUrl.startsWith('https://')
          ? `<img src="${esc(x.imageUrl)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : '';
        return `<a class="news neu" href="${esc(x.link)}" target="_blank" rel="noopener noreferrer">${img}
          <div class="body">${meta ? `<div class="meta ellipsis">${esc(meta)}</div>` : ''}<h3>${esc(x.title)}</h3>${x.summary ? `<p>${esc(x.summary)}</p>` : ''}</div></a>`;
      }).join('')}
    </div>`;

  return `<button class="strip neu row" data-act="tab" data-tab="weather">${strip}<span aria-hidden="true" class="ms" style="color:var(--accent)">chevron_right</span></button>
    <div class="row" style="margin-top:10px"><div class="seg neu grow">${chips(GROUPS, true, n.group, 'group')}</div>
      <button class="circle neu" data-act="news-refresh" aria-label="Оновити"><span aria-hidden="true" class="ms ${n.loading ? 'a-spin' : ''}">refresh</span></button></div>
    <div class="chips">${chips(FEEDS[n.group], false, n.feed, 'feed')}</div>
    ${body}`;
}

/* ---------- модальные окна ---------- */
let opener = null, ownBack = 0;
let drag = null, dragged = false; // перетаскивание полос мышью
const behind = (off) => { $('#view').inert = off; $('.tabs').inert = off; };
function openModal(html) {
  const m = $('#modal'), top = m.hidden ? 0 : m.firstElementChild?.scrollTop;
  if (m.hidden) {
    opener = document.activeElement;
    history.pushState({ modal: true }, ''); // «Назад» на телефоне закрывает окно, а не приложение
  }
  m.innerHTML = html;
  m.hidden = false;
  behind(true);
  m.firstElementChild.scrollTop = top;
  $('.circle', m)?.focus({ preventScroll: true });
}
function hideModal() {
  const m = $('#modal');
  m.hidden = true; m.innerHTML = '';
  behind(false);
  if (opener?.isConnected) opener.focus({ preventScroll: true });
}
function closeModal() {
  hideModal();
  if (history.state?.modal) { ownBack++; history.back(); }
}
window.addEventListener('popstate', () => {
  if (ownBack) { ownBack--; return; }
  if (!$('#modal').hidden) hideModal();
});

const sheetHead = (icon, title, info, btn) => `<div class="row">${icon}<div class="grow"><div data-h style="font-size:18px;line-height:24px;font-weight:600">${title}</div>
      <div class="muted">${esc(info.desc)}</div></div>${btn}</div>`;
function hourModal(t, back) {
  const h = state.weather?.hourly.find((x) => x.t === t);
  if (!h) return;
  const i = wInfo(h.code, h.day), fromDay = back != null;
  openModal(`<div class="sheet neu" role="dialog" aria-modal="true" aria-label="Прогноз на годину">
    ${sheetHead(wIcon(i, 'big'), `${hhmm(t)} · ${round(h.temp)}°`, { desc: `${i.desc}, ${fDate.format(dateUtc(t.slice(0, 10)))}` },
      `<button class="circle neu" data-act="${fromDay ? 'day' : 'close'}" data-i="${back ?? ''}" aria-label="${fromDay ? 'Назад до дня' : 'Закрити'}"><span aria-hidden="true" class="ms">${fromDay ? 'arrow_back' : 'close'}</span></button>`)}
    <div class="tiles three">
      ${tile('thermostat', val(h.feels, '°'), 'Відчувається', '#FFB74D')}
      ${tile('air', val(h.wind, ' м/с'), 'Вітер', '#80CBC4')}
      ${tile('water_drop', val(h.hum, '%'), 'Вологість', '#64B5F6')}
      ${tile('rainy', val(h.pop, '%'), 'Опади', '#64B5F6')}
      ${tile('light_mode', val(h.uv), 'UV-індекс', uvColor(h.uv ?? 0))}
      ${tile('speed', mmHg(h.pres), 'мм рт. ст.', '#FFB74D')}
    </div>
  </div>`);
}

function dayModal(i) {
  const w = state.weather, d = w?.daily[i];
  if (!d) return;
  const di = wInfo(d.code), [weekday, date] = fFull.format(dateUtc(d.d)).split(', ');
  const hours = w.hourly.filter((h) => h.t.startsWith(d.d));
  openModal(`<div class="sheet neu" role="dialog" aria-modal="true" aria-label="Прогноз на день">
    ${sheetHead(wIcon(di, 'big'), cap(weekday), { desc: `${date} · ${di.desc}` }, '<button class="circle neu" data-act="close" aria-label="Закрити"><span aria-hidden="true" class="ms">close</span></button>')}
    <div class="tiles three">
      ${tile('arrow_upward', round(d.max) + '°', 'Максимум', '#FFB74D')}
      ${tile('arrow_downward', round(d.min) + '°', 'Мінімум', '#64B5F6')}
      ${tile('rainy', (d.sum || 0).toFixed(1) + ' мм', 'Опади', '#64B5F6')}
      ${tile('light_mode', d.uv != null ? round(d.uv) : '—', 'UV-індекс', uvColor(d.uv ?? 0))}
      ${tile('wb_twilight', hhmm(d.sunrise) || '—', 'Схід', '#FFD060')}
      ${tile('bedtime', hhmm(d.sunset) || '—', 'Захід', '#FF8866')}
    </div>
    ${hours.length ? `<div style="margin-top:18px">${hoursStrip(hours, i)}</div>` : ''}
  </div>`);
}

function settingsModal() {
  openModal(`<div class="sheet neu" role="dialog" aria-modal="true" aria-label="Налаштування">
    <div class="row" style="margin-bottom:16px"><div class="grow" style="font-size:20px;font-weight:600">Тема</div>
      <button class="circle neu" data-act="close" aria-label="Закрити"><span aria-hidden="true" class="ms">close</span></button></div>
    <div class="themes">${THEMES.map((t) => `<button class="theme" data-act="theme" data-id="${t.id}" style="background:${t.background};color:${t.onBackground}">
      <span class="dots"><i style="background:${t.accent}"></i><i style="background:${t.surfaceLight}"></i><i style="background:${t.surfaceDark}"></i></span>
      <span class="row"><b class="grow">${esc(t.name)}</b>${t.id === state.theme ? `<span aria-hidden="true" class="ms" style="color:${t.accent}">check</span>` : ''}</span></button>`).join('')}</div>
  </div>`);
}

/* ---------- отрисовка и события ---------- */
function render() {
  const view = $('#view');
  const hadFocus = document.activeElement?.id === 'q';
  // Перерисовка не должна сбрасывать прокрутку полос (часы, темы новостей).
  const key = state.tab === 'news' ? 'news-' + state.news.group : 'weather';
  const strips = view.dataset.key === key ? [...view.querySelectorAll('.hours, .chips')] : [];
  const lefts = strips.map((el) => el.scrollLeft), dragging = drag ? strips.indexOf(drag.el) : -1;
  view.innerHTML = state.tab === 'news' ? newsView() : weatherView();
  view.dataset.key = key;
  view.querySelectorAll('.hours, .chips').forEach((el, i) => {
    if (lefts[i]) el.scrollLeft = lefts[i];
    if (i === dragging) drag.el = el; // перерисовка не обрывает перетаскивание
  });
  document.querySelectorAll('.tab').forEach((b) => {
    const on = b.dataset.tab === state.tab;
    b.classList.toggle('on', on);
    b.setAttribute('aria-selected', on);
  });
  if (state.tab === 'weather') {
    renderResults();
    const q = $('#q');
    if (q && hadFocus) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
  }
}

function setTab(tab) {
  if (state.tab === tab) return;
  state.tab = tab;
  history.replaceState(null, '', location.pathname + location.search + (tab === 'news' ? '#news' : ''));
  window.scrollTo(0, 0);
  render();
  if (tab === 'news' && !state.news.loading) loadNews(); // свежие (до 10 минут) берутся из памяти
}

let dayLeft = 0;
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act], .tab');
  if (!el) {
    if (e.target.id === 'modal') closeModal();
    return;
  }
  if (el.classList.contains('tab')) return setTab(el.dataset.tab);
  const act = el.dataset.act;
  switch (act) {
    case 'search': {
      const open = !state.search.open;
      setSearch(open);
      render();
      if (open) $('#q')?.focus();
      break;
    }
    case 'city': selectCity(Number(el.dataset.i)); break;
    case 'gps':
      state.loc = { ...state.loc, gps: !state.loc.gps };
      store.set('loc', state.loc);
      refreshWeather();
      break;
    case 'refresh': refreshWeather(); break;
    case 'settings': settingsModal(); break;
    case 'theme': applyTheme(el.dataset.id); settingsModal(); $(`.theme[data-id=${el.dataset.id}]`).focus({ preventScroll: true }); render(); break;
    case 'day': {
      const left = el.closest('.sheet') ? dayLeft : 0; // возврат из окна часа — на то же место
      dayModal(Number(el.dataset.i));
      if (left) $('.sheet .hours').scrollLeft = left;
      break;
    }
    case 'hour': dayLeft = el.closest('.sheet .hours')?.scrollLeft ?? 0; hourModal(el.dataset.t, el.dataset.back == null ? null : Number(el.dataset.back)); break;
    case 'scroll': {
      const strip = el.closest('.hwrap').querySelector('.hours');
      strip.scrollBy({ left: Number(el.dataset.dir) * (strip.clientWidth + 8), behavior: 'smooth' });
      break;
    }
    case 'close': closeModal(); break;
    case 'tab': setTab(el.dataset.tab); break;
    case 'group': {
      const g = el.dataset.id;
      if (g !== state.news.group) selectFeed(lastFeed[g]);
      break;
    }
    case 'feed': selectFeed(el.dataset.id); break;
    case 'news-refresh': loadNews(true); break;
  }
});
document.addEventListener('input', (e) => { if (e.target.id === 'q') onSearchInput(e.target.value); });
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (!$('#modal').hidden) closeModal();
    else if (state.search.open) { setSearch(false); render(); }
  }
  if (e.key === 'Enter' && e.target.id === 'q' && state.search.results.length) selectCity(0);
});
window.addEventListener('hashchange', () => setTab(location.hash === '#news' ? 'news' : 'weather'));
/** Прогноз старше 30 минут и открытые новости старше 10 минут обновляем сами. */
function freshen() {
  if (document.visibilityState !== 'visible') return;
  if (!state.wLoading && (!state.weather || Date.now() - state.weather.updatedAt > 30 * 60 * 1000)) refreshWeather();
  if (state.tab === 'news' && !state.news.loading && window.scrollY < 200) {
    const mem = memNews.get(state.news.feed);
    if (!mem || Date.now() - mem.at > 10 * 60 * 1000) loadNews();
  }
}
document.addEventListener('visibilitychange', freshen);
window.addEventListener('online', freshen);
setInterval(freshen, 5 * 60 * 1000);

/* ---------- прокрутка горизонтальных полос мышью (на тач-экранах работает свайп) ---------- */
const strip = (e) => { const el = e.target.closest?.('.hours, .chips'); return el && el.scrollWidth > el.clientWidth ? el : null; };
document.addEventListener('wheel', (e) => {
  const el = strip(e);
  if (!el || e.ctrlKey || e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
  const max = el.scrollWidth - el.clientWidth;
  // На краю полосы колесо снова прокручивает страницу.
  if (e.deltaY < 0 ? el.scrollLeft <= 0 : el.scrollLeft >= max - 1) return;
  e.preventDefault();
  el.scrollLeft += e.deltaMode === 1 ? e.deltaY * 30 : e.deltaY;
}, { passive: false });
document.addEventListener('pointerdown', (e) => {
  dragged = false;
  const el = e.pointerType === 'mouse' && e.button === 0 ? strip(e) : null;
  // Нажатие на саму полосу прокрутки обрабатывает браузер.
  if (el && e.clientY < el.getBoundingClientRect().top + el.clientHeight) drag = { el, x: e.clientX, left: el.scrollLeft };
});
document.addEventListener('pointermove', (e) => {
  if (!drag) return;
  const dx = e.clientX - drag.x;
  if (Math.abs(dx) > 5) dragged = true;
  if (dragged) drag.el.scrollLeft = drag.left - dx;
});
// Мышью останавливаемся ровно на границе часа (на тач-экранах это делает scroll-snap).
document.addEventListener('scrollend', (e) => {
  const el = e.target;
  if (drag || !el.matches?.('.hours') || !matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  const step = el.children[1] ? el.children[1].offsetLeft - el.children[0].offsetLeft : 0;
  const to = step ? Math.min(Math.round(el.scrollLeft / step) * step, el.scrollWidth - el.clientWidth) : 0;
  if (Math.abs(to - el.scrollLeft) > 1.5) el.scrollTo({ left: to, behavior: 'smooth' });
}, true);
for (const t of ['pointerup', 'pointercancel']) document.addEventListener(t, () => { drag = null; setTimeout(() => { dragged = false; }); });
// После перетаскивания не нажимаем кнопку под курсором.
document.addEventListener('click', (e) => { if (dragged) { dragged = false; e.preventDefault(); e.stopPropagation(); } }, true);

/* ---------- старт ---------- */
if (history.state?.modal) history.replaceState(null, '');
applyTheme(state.theme);
render();
refreshWeather();
if (state.tab === 'news') loadNews();
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  // Вышла новая версия — показываем её сразу, а не со второго открытия.
  if (navigator.serviceWorker.controller) navigator.serviceWorker.addEventListener('controllerchange', () => { if ($('#modal').hidden && !state.search.open) location.reload(); }, { once: true });
  navigator.serviceWorker.register('sw.js', { scope: '/WeatherInformer' }).catch(() => {});
}
