// Campus weather from Open-Meteo and NTD rates from ExchangeRate-API.
// Both are free and need no key. Weather refreshes every 15 minutes; rates every hour.
const CAMPUS_WEATHER_MS = 15 * 60 * 1000;
const CAMPUS_FX_MS = 60 * 60 * 1000;
const CAMPUS_WEATHER_URL =
  "https://api.open-meteo.com/v1/forecast?latitude=25.0354&longitude=121.4324&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m,is_day&daily=temperature_2m_max,temperature_2m_min&timezone=Asia%2FTaipei&forecast_days=1";
const CAMPUS_FX_URL = "https://open.er-api.com/v6/latest/TWD";

const WEATHER_TEXT = {
  0: ["Clear", "晴"],
  1: ["Mainly clear", "大致晴朗"],
  2: ["Partly cloudy", "多雲時晴"],
  3: ["Overcast", "陰"],
  45: ["Fog", "霧"],
  48: ["Rime fog", "霧凇"],
  51: ["Light drizzle", "小毛毛雨"],
  53: ["Drizzle", "毛毛雨"],
  55: ["Dense drizzle", "大毛毛雨"],
  56: ["Freezing drizzle", "凍毛毛雨"],
  57: ["Heavy freezing drizzle", "強凍毛毛雨"],
  61: ["Light rain", "小雨"],
  63: ["Rain", "雨"],
  65: ["Heavy rain", "大雨"],
  66: ["Freezing rain", "凍雨"],
  67: ["Heavy freezing rain", "強凍雨"],
  71: ["Light snow", "小雪"],
  73: ["Snow", "雪"],
  75: ["Heavy snow", "大雪"],
  77: ["Snow grains", "雪粒"],
  80: ["Light showers", "小陣雨"],
  81: ["Showers", "陣雨"],
  82: ["Heavy showers", "強陣雨"],
  85: ["Light snow showers", "小陣雪"],
  86: ["Heavy snow showers", "大陣雪"],
  95: ["Thunderstorm", "雷雨"],
  96: ["Thunderstorm with hail", "雷雨夾冰雹"],
  99: ["Thunderstorm with heavy hail", "強雷雨夾冰雹"]
};

const campusLive = {
  weather: null,
  fx: null,
  weatherError: false,
  fxError: false,
  generation: 0,
  timers: [],
  flights: {}
};

function campusCopy() {
  const lang = typeof getLang === "function" ? getLang() : "en";
  return { lang, t: (I18N[lang] && I18N[lang].home) || I18N.en.home, zh: lang === "zh" };
}

function campusCache(kind, value) {
  const key = kind === "weather" ? "immba-live-weather" : "immba-live-fx";
  try {
    if (value === undefined) {
      const saved = JSON.parse(localStorage.getItem(key) || "null");
      return saved && typeof saved.fetchedAt === "number" ? saved : null;
    }
    localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    return null;
  }
  return value;
}

function campusStale(saved, maxAge) {
  return !saved || Date.now() - saved.fetchedAt >= maxAge;
}

function campusClearTimers() {
  campusLive.timers.forEach((id) => clearTimeout(id));
  campusLive.timers = [];
}

function campusTaipei(stamp, zh) {
  try {
    return new Intl.DateTimeFormat(zh ? "zh-Hant-TW" : "en-GB", {
      timeZone: "Asia/Taipei",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23"
    }).format(new Date(stamp));
  } catch (error) {
    return "";
  }
}

function campusNumber(value, digits) {
  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits
  }).format(value);
}

function campusIcon(code, day) {
  const night = day === 0;
  const kind =
    code === 0 || code === 1 ? (night ? "moon" : "sun") :
    code === 2 ? (night ? "moon-cloud" : "sun-cloud") :
    code === 45 || code === 48 ? "fog" :
    (code >= 51 && code <= 57) || (code >= 61 && code <= 67) || (code >= 80 && code <= 82) ? "rain" :
    (code >= 71 && code <= 77) || code === 85 || code === 86 ? "snow" :
    code >= 95 ? "storm" : "cloud";
  const stroke = 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" stroke-linejoin="miter"';
  const paths = {
    sun: `<circle cx="24" cy="24" r="7" ${stroke}/><path ${stroke} d="M24 5v6M24 37v6M5 24h6M37 24h6M10 10l4 4M34 34l4 4M38 10l-4 4M14 34l-4 4"/>`,
    moon: `<path ${stroke} d="M28 8a14 14 0 1 0 8 24 11 11 0 0 1-8-24z"/>`,
    "sun-cloud": `<circle cx="18" cy="16" r="6" ${stroke}/><path ${stroke} d="M18 4v3M8 16H5M12 9l-2-2"/><path ${stroke} d="M16 34h18a7 7 0 0 0 1-14 9 9 0 0 0-17-2A7 7 0 0 0 16 34z"/>`,
    "moon-cloud": `<path ${stroke} d="M20 8a8 8 0 0 0 5 14"/><path ${stroke} d="M16 36h18a7 7 0 0 0 0-14 9 9 0 0 0-16 1 7 7 0 0 0-2 13z"/>`,
    cloud: `<path ${stroke} d="M14 34h20a8 8 0 0 0 1-16 11 11 0 0 0-21-2 8 8 0 0 0 0 18z"/>`,
    fog: `<path ${stroke} d="M10 18h28M8 24h32M12 30h24"/>`,
    rain: `<path ${stroke} d="M14 26h20a8 8 0 0 0 1-16 11 11 0 0 0-21-1 7 7 0 0 0 0 17z"/><path ${stroke} d="M16 32l-2 6M24 32l-2 6M32 32l-2 6"/>`,
    snow: `<path ${stroke} d="M14 24h20a8 8 0 0 0 1-16 11 11 0 0 0-21-1 7 7 0 0 0 0 17z"/><path ${stroke} d="M18 32v6M16 35h4M26 32v6M24 35h4M34 32v6M32 35h4"/>`,
    storm: `<path ${stroke} d="M14 24h20a8 8 0 0 0 1-16 11 11 0 0 0-21-1 7 7 0 0 0 0 17z"/><path ${stroke} d="M22 28l-4 8h6l-4 8"/>`
  };
  return `<svg viewBox="0 0 48 48" aria-hidden="true">${paths[kind] || paths.cloud}</svg>`;
}

function campusCondition(code, zh) {
  const pair = WEATHER_TEXT[code] || ["Current conditions", "目前天氣"];
  return zh ? pair[1] : pair[0];
}

function campusSource(href, label, zh) {
  const hint = typeof leaveSiteHint === "function" ? leaveSiteHint(zh) : "";
  return `<a href="${href}" target="_blank" rel="noopener noreferrer" title="${hint}">${label}</a>`;
}

function campusMeta(t, zh, stamp, every, sourceHtml, stale) {
  const when = stamp ? `${t.liveUpdated} ${campusTaipei(stamp, zh)} · ` : "";
  return `<p class="live-meta"><span>${when}${every}${stale ? ` · ${t.liveStale}` : ""}</span><span>${t.liveSource} ${sourceHtml}</span></p>`;
}

function campusPaint() {
  const root = document.getElementById("campus-live");
  if (!root) return;
  const { t, zh } = campusCopy();
  const weather = campusLive.weather;
  const fx = campusLive.fx;
  const weatherBody = weather
    ? `<div class="live-main">
        <span class="live-icon">${campusIcon(weather.code, weather.isDay)}</span>
        <div>
          <p class="live-temp">${campusNumber(weather.temp, 1)}<small>°C</small></p>
          <p class="live-cond">${campusCondition(weather.code, zh)}</p>
        </div>
      </div>
      <dl class="live-facts">
        <div><dt>${t.liveTemp}</dt><dd>${campusNumber(weather.temp, 1)}°</dd></div>
        <div><dt>${t.liveHumidity}</dt><dd>${Math.round(weather.humidity)}%</dd></div>
        <div><dt>${t.liveFeels}</dt><dd>${campusNumber(weather.feels, 1)}°</dd></div>
        <div><dt>${t.liveWind}</dt><dd>${Math.round(weather.wind)} <small>km/h</small></dd></div>
      </dl>`
    : `<p class="live-status" role="${campusLive.weatherError ? "alert" : "status"}">${campusLive.weatherError ? t.liveWeatherError : t.liveWeatherLoading}${campusLive.weatherError ? ` <button type="button" class="live-retry" data-live-retry="weather">${t.liveRetry}</button>` : ""}</p>`;
  const rate = (code, perNtd) => {
    const foreign = 1 / perNtd;
    return `<div class="live-rate">
      <span class="live-code">${code}</span>
      <p class="live-figure">${campusNumber(foreign, 2)} <span>${t.liveNtd}</span></p>
      <p class="live-unit">${zh ? `每 1 ${code === "USD" ? "美元" : "歐元"}` : `per 1 ${code === "USD" ? "US dollar" : "euro"}`}</p>
      <p class="live-back">${zh ? `1 新台幣 = ${campusNumber(perNtd, 4)} ${code}` : `1 NTD = ${campusNumber(perNtd, 4)} ${code}`}</p>
    </div>`;
  };
  const fxBody = fx
    ? `<div class="live-rates">${rate("USD", fx.usd)}${rate("EUR", fx.eur)}</div>`
    : `<p class="live-status">${campusLive.fxError ? t.liveFxError : t.liveLoading}${campusLive.fxError ? ` <button type="button" class="live-retry" data-live-retry="fx">${t.liveRetry}</button>` : ""}</p>`;
  root.innerHTML = `
      <article class="live-card" aria-busy="${weather || campusLive.weatherError ? "false" : "true"}">
      <span class="eyebrow">${t.liveWeather}</span>
      <h2>${t.livePlace}</h2>
      <p class="live-detail">${t.livePlaceDetail}</p>
      ${weatherBody}
      ${campusMeta(t, zh, weather && weather.fetchedAt, t.liveWeatherEvery, campusSource("https://open-meteo.com/", "Open-Meteo", zh), campusLive.weatherError && weather)}
    </article>
    <article class="live-card" aria-busy="${fx || campusLive.fxError ? "false" : "true"}">
      <span class="eyebrow">${t.liveFx}</span>
      <h2>${t.liveFxTitle}</h2>
      <p class="live-detail">${zh ? "美元與歐元" : "US dollar and euro"}</p>
      ${fxBody}
      ${campusMeta(t, zh, fx && fx.fetchedAt, t.liveFxEvery, campusSource("https://www.exchangerate-api.com/", "ExchangeRate-API", zh), campusLive.fxError && fx)}
    </article>`;
  root.querySelectorAll("[data-live-retry]").forEach((button) => {
    button.addEventListener("click", () => {
      const kind = button.getAttribute("data-live-retry");
      campusLoad(kind, true);
    });
  });
}

async function campusFetch(url) {
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) throw new Error(String(response.status));
  return response.json();
}

function campusReadWeather(data) {
  const current = data && data.current;
  const daily = data && data.daily;
  const high = daily && daily.temperature_2m_max && daily.temperature_2m_max[0];
  const low = daily && daily.temperature_2m_min && daily.temperature_2m_min[0];
  const values = current
    ? [current.temperature_2m, current.apparent_temperature, current.relative_humidity_2m, current.wind_speed_10m, high, low]
    : [];
  if (!values.every(Number.isFinite)) throw new Error("weather");
  return {
    fetchedAt: Date.now(),
    temp: current.temperature_2m,
    feels: current.apparent_temperature,
    humidity: current.relative_humidity_2m,
    wind: current.wind_speed_10m,
    code: current.weather_code,
    isDay: current.is_day,
    high,
    low
  };
}

function campusReadFx(data) {
  const usd = data && data.rates && data.rates.USD;
  const eur = data && data.rates && data.rates.EUR;
  if (data.result !== "success" || !(usd > 0) || !(eur > 0)) throw new Error("fx");
  return { fetchedAt: Date.now(), usd, eur };
}

function campusLoad(kind, force) {
  const maxAge = kind === "weather" ? CAMPUS_WEATHER_MS : CAMPUS_FX_MS;
  const saved = campusLive[kind];
  if (!force && saved && !campusStale(saved, maxAge)) return Promise.resolve(saved);
  if (campusLive.flights[kind]) return campusLive.flights[kind];
  const url = kind === "weather" ? CAMPUS_WEATHER_URL : CAMPUS_FX_URL;
  const read = kind === "weather" ? campusReadWeather : campusReadFx;
  campusLive.flights[kind] = campusFetch(url)
    .then((data) => {
      const next = read(data);
      campusLive[kind] = next;
      campusLive[kind === "weather" ? "weatherError" : "fxError"] = false;
      campusCache(kind, next);
      campusPaint();
      return next;
    })
    .catch(() => {
      campusLive[kind === "weather" ? "weatherError" : "fxError"] = true;
      campusPaint();
      return null;
    })
    .finally(() => {
      delete campusLive.flights[kind];
    });
  return campusLive.flights[kind];
}

function campusArm(kind) {
  const maxAge = kind === "weather" ? CAMPUS_WEATHER_MS : CAMPUS_FX_MS;
  const saved = campusLive[kind];
  const age = saved ? Date.now() - saved.fetchedAt : maxAge;
  const wait = Math.min(maxAge, Math.max(5000, maxAge - age));
  const id = setTimeout(function tick() {
    campusLoad(kind, true).finally(() => {
      if (!document.getElementById("campus-live")) return;
      campusLive.timers.push(setTimeout(tick, maxAge));
    });
  }, wait);
  campusLive.timers.push(id);
}

function mountCampusLive() {
  const root = document.getElementById("campus-live");
  if (!root) return;
  const generation = ++campusLive.generation;
  campusClearTimers();
  campusLive.weather = campusLive.weather || campusCache("weather");
  campusLive.fx = campusLive.fx || campusCache("fx");
  campusPaint();
  Promise.all([
    campusStale(campusLive.weather, CAMPUS_WEATHER_MS) ? campusLoad("weather") : null,
    campusStale(campusLive.fx, CAMPUS_FX_MS) ? campusLoad("fx") : null
  ]).finally(() => {
    if (generation !== campusLive.generation || !document.getElementById("campus-live")) return;
    campusArm("weather");
    campusArm("fx");
  });
}

if (!window.__campusLiveWatch) {
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && document.getElementById("campus-live")) mountCampusLive();
  });
  window.__campusLiveWatch = true;
}
