import icons from "./icons.js";
import { earth, robot } from "./scene.js";

// ======================================================
// AEROSENSE AI
// ENVIRONMENTAL SENSOR DATA PATTERN & ANOMALY ANALYZER
// ======================================================

const $ = (q) => document.querySelector(q);

const main = $("main");
const nav = $("nav");
const guide = $("#guide");
const aside = $("aside");

// ======================================================
// ICON GENERATOR
// ======================================================

const icon = (k) =>
  `<svg aria-hidden="true" viewBox="0 0 24 24">${icons[k]
    .map(([tag, attrs]) =>
      `<${tag} ${Object.entries(attrs)
        .map(([k, v]) => k + '="' + v + '"')
        .join(" ")}/>`,
    )
    .join("")}</svg>`;

// ======================================================
// WEBSITE PAGES
// ======================================================

const pages = {

  home: [
    "Overview",
    "layout-dashboard",
    "Explore the archive or open a forecast. Regional averages give each recorded city-day equal weight.",
  ],

  city: [
    "City insights",
    "map-pin",
    "Choose a city and dates. Gaps are missing days. Use the lower handles to zoom, then tap a point to inspect it.",
  ],

  map: [
    "Air map",
    "map",
    "Select a marker to open city insights. The list shows all values. Zoom to separate nearby markers.",
  ],

  forecast: [
    "Forecasts",
    "cloud-sun",
    "Select an hour or day to explore weather, air quality, visibility and estimated smog risk.",
  ],

  anomaly: [
    "Anomalies",
    "scan-line",
    "Seasonal IQR limits use a multiplier of 1.5. Check unusual readings against local records before drawing conclusions.",
  ],

  models: [
    "Models",
    "chart-no-axes-combined",
    "MAE is the average absolute error. RMSE gives larger errors extra weight. Higher R² means a closer fit.",
  ],

  reports: [
    "Reports",
    "files",
    "Change your city and dates under City insights. The downloaded report opens offline in a browser.",
  ],

};

// ======================================================
// VARIABLES AND CONFIGURATION
// ======================================================

const fields = {
  pm25: "PM2.5",
  temperature: "Temperature",
  humidity: "Humidity",
  wind_speed: "Wind speed",
  rain: "Rain",
};

const fmt = (value, digits = 2) =>
  value == null
    ? "—"
    : value.toLocaleString("en-US", {
        maximumFractionDigits: digits,
      });

const unit = "µg/m³";

const chartList = [];

let overview;
let cities;

let cityId = 1172451;

let first = "2018-10-01";
let last = "2026-08-30";

let page;
let cleanup;
let controller;

let version = 0;

let mode = "hour";

let selected = "XGBoost + Weather";

let spanDays = 10;
let forceFeed = false;

let chosenSlot = null;

const city = () =>
  cities.find((c) => c.geonameid === cityId);

// ======================================================
// REUSABLE WEBSITE COMPONENTS
// ======================================================

const button = (
  label,
  i = "arrow-right",
  extra = "",
) =>
  `<button ${extra}>
    ${label}${icon(i)}
  </button>`;

const link = (
  hash,
  label,
  i = "arrow-up-right",
  cls = "btn",
) =>
  `<a class="${cls}" href="#${hash}">
    ${label}${icon(i)}
  </a>`;

const intro = (title, text) =>
  `<div class="intro">

    <small>
      ${icon(pages[page][1])}
      ${pages[page][0]}
    </small>

    <h1>${title}</h1>

    <p>${text}</p>

  </div>`;

const cards = (arr) =>
  `<div class="cards">

    ${arr
      .map(
        ([label, value, i, sub]) => `

          <article>

            <div class="tile">
              ${icon(i)}
            </div>

            <div>

              <label>${label}</label>

              <strong>${value}</strong>

              ${sub ? `<span>${sub}</span>` : ""}

            </div>

          </article>

        `,
      )
      .join("")}

  </div>`;

const plot = (
  title,
  id = "plot",
  sub = "",
) =>
  `<section>

    <h2>${title}</h2>

    <p>${sub}</p>

    <div class="chart" id="${id}"></div>

    <div class="read" aria-live="polite">
      Tap a value to pin it here · Drag the slider to zoom
    </div>

  </section>`;

const options = (arr, value) =>
  arr
    .map(
      ([id, name]) =>
        `<option value="${id}"
          ${value == id ? "selected" : ""}>
          ${name}
        </option>`,
    )
    .join("");

const picker = () =>
  `<label>

    Location

    <select id="place">

      ${options(
        cities.map((c) => [
          c.geonameid,
          c.city,
        ]),
        cityId,
      )}

    </select>

  </label>`;

const loading =
  '<div role="status" class="loading">Processing data…</div>';

// ======================================================
// BACKEND API CONNECTION
// ======================================================

async function api(url, opts = {}) {

  const requestVersion = version;

  const response = await fetch(url, {
    signal: controller?.signal,
    ...opts,
  });

  if (requestVersion !== version) {
    throw new DOMException("Changed", "AbortError");
  }

  if (!response.ok) {

    let message = "Unable to retrieve data.";

    try {

      const errorData = await response.json();

      if (typeof errorData.detail === "string") {
        message = errorData.detail;
      }

    } catch {
      message = "Unable to retrieve data. Please try again.";
    }

    throw Error(message);

  }

  const data = await response.json();

  if (requestVersion !== version) {
    throw new DOMException("Changed", "AbortError");
  }

  return data;

}

// ======================================================
// INTERACTIVE ECHARTS
// ======================================================

function chart(
  id,
  dates,
  series,
  bar = false,
  dual = false,
) {

  const el = $("#" + id);

  const ch = echarts.init(el);

  chartList.push(ch);

  const ax = {

    type: "value",

    axisLabel: {
      color: "#637884",
    },

    splitLine: {
      lineStyle: {
        color: "#e8eff0",
        type: "dashed",
      },
    },

  };

  ch.setOption({

    color: [
      "#069a90",
      "#e79147",
      "#6d72d6",
      "#c95569",
    ],

    animation: !matchMedia(
      "(prefers-reduced-motion:reduce)",
    ).matches,

    animationDuration: 520,

    textStyle: {
      fontFamily: "Manrope, sans-serif",
    },

    grid: {
      left: 8,
      right: 12,
      top: 49,
      bottom: 64,
      containLabel: true,
    },

    legend: {
      top: 4,
      left: 0,
      type: "scroll",
      itemWidth: 16,
    },

    tooltip: {

      trigger: "axis",
      confine: true,

      axisPointer: {

        type: "cross",

        label: {
          precision: 1,
        },

      },

      valueFormatter: (v) => fmt(v),

    },

    xAxis: {

      type: "category",

      data: dates,

      axisLine: {
        show: false,
      },

      axisTick: {
        show: false,
      },

      axisLabel: {
        hideOverlap: true,
        color: "#607780",
      },

    },

    yAxis: dual
      ? [
          ax,
          {
            ...ax,

            splitLine: {
              show: false,
            },
          },
        ]
      : ax,

    dataZoom: [

      {

        type: "inside",

        zoomOnMouseWheel: true,

        moveOnMouseMove: true,

        preventDefaultMouseMove: false,

      },

      {

        type: "slider",

        bottom: 6,

        height: 24,

        borderColor: "#dce9ea",

        fillerColor: "#1bb3a525",

      },

    ],

    series: series.map(([name, data], i) => ({

      name,

      data,

      type:
        name === "Flagged"
          ? "scatter"
          : bar
            ? "bar"
            : "line",

      yAxisIndex:
        dual && i ? 1 : 0,

      showSymbol:
        dates.length < 35 ||
        name === "Flagged",

      symbolSize: 6,

      barMaxWidth: 42,

      itemStyle: {
        borderRadius: [5, 5, 0, 0],
      },

      lineStyle: {
        width: i ? 1.6 : 2,
      },

      areaStyle:
        !bar && !i
          ? {

              color:
                new echarts.graphic.LinearGradient(
                  0,
                  0,
                  0,
                  1,

                  [

                    {
                      offset: 0,
                      color: "#12b5a340",
                    },

                    {
                      offset: 1,
                      color: "#12b5a301",
                    },

                  ],

                ),

            }
          : undefined,

    })),

  });

  ch.getZr().on("click", (e) => {

    const xy = [
      e.offsetX,
      e.offsetY,
    ];

    if (
      !ch.containPixel(
        { gridIndex: 0 },
        xy,
      )
    ) {
      return;
    }

    const [i, y] = ch.convertFromPixel(
      { seriesIndex: 0 },
      xy,
    );

    el.nextElementSibling.textContent = [

      dates[i],

      ...series.map(
        ([name, values]) =>
          name + " " + fmt(values[i]),
      ),

      "Cursor level " + fmt(y),

    ].join("  ·  ");

  });

}

// ======================================================
// PAGE 01 — OVERVIEW
// ======================================================

function home() {

  const o = overview;

  main.innerHTML = `

    <div class="hero">

      <div class="copy">

        <small>

          <i></i>

          Punjab &amp; Islamabad
          &nbsp; / &nbsp; Pakistan

        </small>

        <h1>
          Air quality<br>
          <em>intelligence.</em>
        </h1>

        <p>
          Explore daily PM2.5 levels across 11 locations,
          investigate unusual readings and forecast air quality.
        </p>

        <div class="actions">

          ${link(
            "forecast",
            "See forecast",
            "cloud-sun",
          )}

          ${link(
            "city",
            "Explore cities",
            "map-pin",
            "btn ghost",
          )}

        </div>

      </div>

      <div class="space">

        <canvas
          tabindex="0"
          aria-label="Earth. Drag or use arrow keys to rotate. Scroll to zoom."
        ></canvas>

      </div>

      <div class="controls">

        <span>Drag to orbit</span>

        <button id="auto">Pause</button>

        <button
          id="reset"
          aria-label="Reset globe"
        >
          ${icon("rotate-ccw")}
        </button>

      </div>

    </div>

    <div class="row">

      <h2>Archive overview</h2>

      <span>

        ${icon("calendar-days")}

        Oct 2018 – Aug 2026

      </span>

    </div>

    ${cards([

      [
        "Locations",
        o.locations,
        "map-pin",
        "Punjab & Islamabad",
      ],

      [
        "Daily readings",
        fmt(o.records),
        "database",
        "Recorded city-days",
      ],

      [
        "Mean PM2.5",
        fmt(o.mean),
        "wind",
        unit,
      ],

      [
        "Flagged readings",
        fmt(o.flags),
        "scan-line",
        "Seasonal IQR × 1.5",
      ],

    ])}

  `;

  try {

    cleanup = earth(
      $(".space canvas"),
    );

  } catch {

    $(".space").classList.add("fallback");

    $(".controls")?.remove();

  }

}

// ======================================================
// TABLE GENERATOR
// ======================================================

function table(head, rows) {

  return `

    <div class="table">

      <table>

        <thead>

          <tr>

            ${head
              .map(
                (x) => `<th>${x}</th>`,
              )
              .join("")}

          </tr>

        </thead>

        <tbody>

          ${rows
            .map(
              (row) => `

                <tr>

                  ${row
                    .map(
                      (x) => `<td>${x}</td>`,
                    )
                    .join("")}

                </tr>

              `,
            )
            .join("")}

        </tbody>

      </table>

    </div>

  `;

}

// ======================================================
// PAGE 02 — AIR QUALITY MAP
// ======================================================

async function map() {

  main.innerHTML =
    intro(
      "Air quality map",
      "Explore 11 locations. Zoom or pan, then select a point to open its profile.",
    ) +

    `

    <section>

      <div class="mapgrid">

        <div>

          <div id="geo"></div>

          <div class="actions">

            ${button(
              "Fit Pakistan",
              "focus",
              'id="fit" class="soft"',
            )}

            ${button(
              "Zoom to cities",
              "zoom-in",
              'id="zoom" class="soft"',
            )}

          </div>

        </div>

        <div>

          <small>
            Average PM2.5 · µg/m³
          </small>

          <div id="list"></div>

        </div>

      </div>

      <p>
        October 2018 – August 2026 · Green to red
        shows lower to higher means.
        Natural Earth boundaries are indicative.
      </p>

    </section>

  `;

  const geo = await api(
    "/web/lib/region.json",
  );

  echarts.registerMap("region", geo);

  const ch = echarts.init($("#geo"));

  chartList.push(ch);

  function draw() {

    const values = cities.map(
      (c) => c.mean,
    );

    ch.setOption(

      {

        tooltip: {

          confine: true,

          formatter: (p) =>
            p.seriesType === "scatter"
              ? p.name +
                " · " +
                fmt(p.value[2]) +
                " " +
                unit
              : "Pakistan",

        },

        geo: {

          map: "region",

          roam: true,

          zoom: 1,

          aspectScale: 0.91,

          scaleLimit: {
            min: 1,
            max: 18,
          },

          itemStyle: {
            areaColor: "#d4e8e3",
            borderColor: "#88ada9",
          },

          silent: false,

          emphasis: {
            disabled: true,
          },

        },

        visualMap: {

          type: "continuous",

          dimension: 2,

          min: Math.floor(
            Math.min(...values),
          ),

          max: Math.ceil(
            Math.max(...values),
          ),

          inRange: {

            color: [
              "#078c90",
              "#ffbb50",
              "#ce4756",
            ],

          },

          left: 6,
          bottom: 5,
          itemHeight: 85,

        },

        series: [

          {

            type: "scatter",

            coordinateSystem: "geo",

            symbolSize: 13,

            emphasis: {

              scale: 1.5,

              label: {

                show: true,

                position: "top",

                backgroundColor: "#fff",

                padding: 6,

                formatter: "{b}",

              },

            },

            itemStyle: {

              opacity: 0.92,

              borderColor: "white",

              borderWidth: 1,

            },

            data: cities.map((c, i) => ({

              name: c.city,

              value: [

                c.longitude,

                c.latitude,

                values[i],

              ],

            })),

          },

        ],

      },

      true,

    );

    $("#list").innerHTML = cities

      .map(

        (c, i) => `

          <button
            data-i="${i}"
            class="pin"
          >

            <span>

              ${icon("map-pin")}

              ${c.city}

            </span>

            <b>${fmt(values[i])}</b>

          </button>

        `,

      )

      .join("");

    function focus(i) {

      ch.dispatchAction({

        type: "downplay",

        seriesIndex: 0,

      });

      ch.dispatchAction({

        type: "highlight",

        seriesIndex: 0,

        dataIndex: i,

      });

      document
        .querySelectorAll(".pin")
        .forEach((element, j) =>

          element.classList.toggle(
            "chosen",
            i === j,
          ),

        );

    }

    document
      .querySelectorAll(".pin")
      .forEach((element, i) => {

        element.onclick = () =>
          openCity(cities[i].geonameid);

        element.onmouseenter =
          element.onfocus = () => focus(i);

      });

    focus(
      cities.indexOf(city()),
    );

  }

  $("#fit").onclick = draw;

  $("#zoom").onclick = () =>

    ch.setOption({

      geo: {

        center: [72.5, 32.1],

        zoom: 2.05,

      },

    });

  function openCity(id) {

    cityId = id;

    location.hash = "city";

  }

  ch.on("click", (p) => {

    if (p.seriesType === "scatter") {

      openCity(
        cities[p.dataIndex].geonameid,
      );

    }

  });

  draw();

}

// ======================================================
// NAVIGATION MENU
// ======================================================

function menu(open) {

  nav.classList.toggle("open", open);

  $("#menu").innerHTML = icon(
    open ? "x" : "menu",
  );

  $("#menu").setAttribute(
    "aria-expanded",
    open,
  );

}

$("#menu").onclick = () =>
  menu(!nav.classList.contains("open"));

nav.onclick = () => menu(false);

guide.onclick = () => {

  aside.hidden = !aside.hidden;

  guide.setAttribute(
    "aria-expanded",
    !aside.hidden,
  );

};

addEventListener("keydown", (e) => {

  if (e.key === "Escape") {

    menu(false);

    aside.hidden = true;

    guide.setAttribute(
      "aria-expanded",
      false,
    );

  }

});

try {

  robot($("#guide canvas"));

} catch {

  guide.innerHTML = icon("bot");

}

// ======================================================
// MAIN WEBSITE RENDERING
// ======================================================

async function render() {

  observer.disconnect();

  version++;

  controller?.abort();

  controller = new AbortController();

  cleanup?.();

  cleanup = null;

  chartList
    .splice(0)
    .forEach((c) => c.dispose());

  page = Object.hasOwn(
    pages,
    location.hash.slice(1),
  )
    ? location.hash.slice(1)
    : "home";

  document.title =
    pages[page][0] + " | AeroSense AI";

  nav.innerHTML = Object.entries(pages)

    .map(

      ([id, [title, i]]) => `

        <a
          href="#${id}"
          ${page === id
            ? 'aria-current="page"'
            : ""}
        >

          ${icon(i)}

          ${title}

        </a>

      `,

    )

    .join("");

  menu(false);

  main.innerHTML = loading;

  scrollTo(0, 0);

  aside.innerHTML = `

    <small>
      ${icon("leaf")} Aero · Field guide
    </small>

    <h2>${pages[page][0]}</h2>

    <p>${pages[page][2]}</p>

    ${link(

      page === "reports"
        ? "city"
        : "reports",

      page === "reports"
        ? "Explore cities"
        : "Build report",

    )}

  `;

  aside.onclick = () => {

    if (!aside.hidden) {
      guide.click();
    }

  };

  try {

    if (!overview) {

      [overview, cities] = await Promise.all([

        api("/api/overview"),

        api("/cities"),

      ]);

      const names = cities.map(
        (c) => c.city,
      );

      for (const c of cities) {

        if (
          names.indexOf(c.city) !==
          names.lastIndexOf(c.city)
        ) {

          c.city += " · " + c.geonameid;

        }

      }

      if (!city() && cities.length) {

        cityId = cities[0].geonameid;

      }

    }

    await {

      home,

      city: study,

      anomaly: study,

      reports: study,

      map,

      models,

      forecast: forecasts,

    }[page]();

    document
      .querySelectorAll("section, article")
      .forEach((el) =>
        observer.observe(el),
      );

  } catch (e) {

    if (e.name === "AbortError") {
      return;
    }

    const out = $("#result") || main;

    out.innerHTML = `

      <section role="alert">

        <p></p>

        <button id="retry">
          Retry
        </button>

      </section>

    `;

    out.querySelector("p").textContent =
      e.message;

    $("#retry").onclick = render;

    out.querySelector("section")
      ?.classList.add("reveal");

  }

}

// ======================================================
// PAGE TRANSITIONS AND CHART RESIZING
// ======================================================

const observer = new IntersectionObserver(

  (entries) =>

    entries.forEach((entry) => {

      if (entry.isIntersecting) {

        entry.target.classList.add("reveal");

        observer.unobserve(entry.target);

      }

    }),

);

for (const eventName of [

  "beforeprint",
  "afterprint",
  "resize",

]) {

  addEventListener(eventName, () =>

    chartList.forEach((c) => c.resize()),

  );

}

addEventListener(

  "scroll",

  () => {

    if (page === "home" && scrollY < 850) {

      main.style.setProperty(
        "--shift",
        scrollY * 0.22 + "px",
      );

    }

  },

  { passive: true },

);

addEventListener("hashchange", render);

// ======================================================
// WEATHER CONDITIONS
// ======================================================

function sky(r) {

  const n = r.code;

  if (n == null) {
    return ["—", "Unavailable"];
  }

  if (n >= 95) {
    return ["⛈️", "Thunderstorms"];
  }

  if (
    n >= 85 ||
    (n >= 71 && n <= 77)
  ) {
    return ["❄️", "Snow"];
  }

  if (n >= 80) {
    return ["🌦️", "Showers"];
  }

  if (n >= 61) {
    return ["🌧️", "Rain"];
  }

  if (n >= 51) {
    return ["🌦️", "Drizzle"];
  }

  if (n >= 45) {
    return ["🌫️", "Fog"];
  }

  if (n === 3) {
    return ["☁️", "Overcast"];
  }

  if (r.light === 0) {

    return [

      "🌙",

      n === 0
        ? "Clear night"
        : "Partly cloudy",

    ];

  }

  return n >= 1
    ? ["🌤️", "Partly cloudy"]
    : ["☀️", "Clear"];

}

// ======================================================
// PAKISTAN DATE FORMAT
// ======================================================

const dayName = (d) =>

  new Date(
    d + "T12:00:00+05:00",
  ).toLocaleDateString(

    "en-GB",

    {

      timeZone: "Asia/Karachi",

      weekday: "short",

      day: "numeric",

      month: "short",

    },

  );

// ======================================================
// AQI CLASSIFICATION
// ======================================================

function quality(value) {

  if (value == null) {
    return "Unavailable";
  }

  if (value <= 50) {
    return "Good";
  }

  if (value <= 100) {
    return "Moderate";
  }

  if (value <= 150) {
    return "Unhealthy for sensitive groups";
  }

  if (value <= 200) {
    return "Unhealthy";
  }

  if (value <= 300) {
    return "Very unhealthy";
  }

  return "Hazardous";

}

const pretty = (
  value,
  suffix = "",
  digits = 0,
) =>
  value == null
    ? "—"
    : fmt(value, digits) + suffix;

// ======================================================
// WEATHER SVG ICONS
// ======================================================

function symbolWeather(row, id) {

  const n = row.code;

  if (n == null) {
    return "—";
  }

  const moon = row.light === 0;

  const cloud = n >= 1;

  const wet = n >= 51;

  const snow =
    (n >= 71 && n <= 77) ||
    n === 85 ||
    n === 86;

  const sun = moon

    ? `

      <path
        d="M44 10A24 24 0 1 0 65 43Q30 48 44 10Z"
        fill="#fef7ce"
      />

    `

    : `

      <g
        class="sunbeams"
        stroke="#ffbe42"
        stroke-width="4"
        stroke-linecap="round"
      >

        ${Array.from(

          { length: 10 },

          (_, i) =>

            `<path
              d="M43 5v6"
              transform="rotate(${i * 36} 43 36)"
            />`,

        ).join("")}

      </g>

      <circle
        cx="43"
        cy="36"
        r="20"
        fill="url(#s${id})"
      />

    `;

  return `

    <svg
      viewBox="0 0 108 92"
      aria-hidden="true"
      class="weatherIcon"
    >

      <defs>

        <radialGradient
          id="s${id}"
          cx=".37"
          cy=".28"
          r=".82"
        >

          <stop stop-color="#fff6ac"/>

          <stop
            offset=".6"
            stop-color="#ffcb39"
          />

          <stop
            offset="1"
            stop-color="#ff8420"
          />

        </radialGradient>

        <linearGradient
          id="c${id}"
          x2="0"
          y2="1"
        >

          <stop stop-color="#fff"/>

          <stop
            offset=".5"
            stop-color="#e4f3ff"
          />

          <stop
            offset="1"
            stop-color="${
              wet ? "#738eaf" : "#a1bfdb"
            }"
          />

        </linearGradient>

      </defs>

      ${n < 3 ? sun : ""}

      ${
        cloud

          ? `<path
              d="M26 66a16 16 0 0 1-2-32 20 20 0 0 1 19-9 23 23 0 0 1 42 12 15 15 0 1 1-1 29Z"
              fill="url(#c${id})"
            />`

          : ""
      }

      ${
        n >= 95

          ? `<path
              fill="#ffc840"
              d="M52 50L37 75h13l-4 16 24-28H56l10-13Z"
            />`

          : wet

            ? `<g
                stroke="#40bdf5"
                stroke-width="5"
                stroke-linecap="round"
              >

                ${
                  snow

                    ? '<path d="M31 76h1m18 6h1m18-6h1"/>'

                    : '<path d="M36 73l-3 8m22-8-5 13m24-13-3 8"/>'
                }

              </g>`

            : n >= 45

              ? `<path
                  stroke="#a2bfce"
                  stroke-width="5"
                  d="M20 72h50M36 81h52"
                />`

              : ""
      }

    </svg>

  `;

}

// ======================================================
// LOCATION SELECTION
// ======================================================

function controls() {

  $("#place").onchange = (e) => {

    cityId = Number(e.target.value);

    chosenSlot = null;

    render();

  };

}

// ======================================================
// CITY INSIGHTS, ANOMALIES AND REPORTS
// ======================================================

async function study() {

  const cityPage = page === "city";

  const report = page === "reports";

  const dates = `${first} – ${last}`;

  main.innerHTML = cityPage

    ? `

      <h1>City insights</h1>

      <form id="period">

        ${picker()}

        <label>

          From

          <input
            type="date"
            id="from"
            required
            min="${overview.start}"
            max="${overview.end}"
            value="${first}"
          >

        </label>

        <label>

          Through

          <input
            type="date"
            id="to"
            required
            min="${overview.start}"
            max="${overview.end}"
            value="${last}"
          >

        </label>

        ${button(
          "Apply",
          "sliders-horizontal",
        )}

        ${button(
          "Full range",
          "rotate-ccw",
          'class="soft" type="button" id="all"',
        )}

      </form>

    `

    : `

      <h1>

        ${report
          ? "Air quality report"
          : "Unusual readings"}

      </h1>

      <div class="row">

        <h2>${city().city}</h2>

        <a href="#city">

          ${dates} · Change

        </a>

      </div>

    `;

  main.insertAdjacentHTML(

    "beforeend",

    '<div id="result">' +
      loading +
    "</div>",

  );

  if (cityPage) {

    const form = $("#period");

    form.oninput = () => {

      $("#to").setCustomValidity("");

      $("#result").hidden = true;

    };

    form.onsubmit = (e) => {

      e.preventDefault();

      if (
        $("#from").value >
        $("#to").value
      ) {

        $("#to").setCustomValidity(
          "Select an end date on or after the start.",
        );

        form.reportValidity();

        return;

      }

      cityId = +$("#place").value;

      first = $("#from").value;

      last = $("#to").value;

      render();

    };

    $("#all").onclick = () => {

      $("#from").value = overview.start;

      $("#to").value = overview.end;

      $("#to").setCustomValidity("");

      form.requestSubmit();

    };

  }

  const r = await api(

    "/api/study/" +
      cityId +
      "?first=" +
      first +
      "&last=" +
      last,

  );

  const rows = r.data.data;

  const valid = rows.filter(
    (x) => x[1] != null,
  );

  const flags = valid.filter(
    (x) => x[4],
  );

  const s = r.stats.pm25;

  const box = $("#result");

  if (!s) {

    box.innerHTML = `

      <section>

        No readings in this period.
        Pollution and anomaly counts are unavailable.

      </section>

    `;

    return;

  }

  // ====================================================
  // DESCRIPTIVE STATISTICS
  // ====================================================

  const stats = Object.entries(r.stats)

    .map(([k, x]) => [

      fields[k],

      ...[

        x.mean,

        x.median,

        x.minimum,

        x.maximum,

        x.span,

        x.variance,

        x.std,

        x.correlation,

      ].map((n) => fmt(n, 3)),

    ]);

  const summary = table(

    [

      "Variable",

      "Mean",

      "Median",

      "Min",

      "Max",

      "Range",

      "Variance",

      "Std. dev.",

      "r with PM2.5",

    ],

    stats,

  );

  const datesList = rows.map(
    (x) => x[0],
  );

  const pm = rows.map(
    (x) => x[1],
  );

  // ====================================================
  // CITY INSIGHTS
  // ====================================================

  if (cityPage) {

    box.innerHTML =

      cards([

        [
          "Observed days",
          fmt(s.count),
          "database",
        ],

        [
          "Missing days",
          r.missing,
          "calendar-days",
        ],

        [
          "Mean PM2.5",
          fmt(s.mean),
          "wind",
          unit,
        ],

        [
          "Peak PM2.5",
          fmt(s.maximum),
          "activity",
          unit,
        ],

      ]) +

      plot(

        "Daily PM2.5",

        "plot",

        "µg/m³ · Gaps mark missing dates.",

      ) +

      `

        <details class="fold">

          <summary>
            Statistics and weather relationships
          </summary>

          ${summary}

          <p>
            Negative r means the two values tend
            to move in opposite directions.
            Weather uses archive units.
          </p>

        </details>

      `;

    chart(

      "plot",

      datesList,

      [
        ["PM2.5", pm],
      ],

    );

  }

  // ====================================================
  // ANOMALY DETECTION
  // ====================================================

  else if (!report) {

    const high = flags.filter(
      (x) => x[1] > x[3],
    ).length;

    box.innerHTML =

      `

        <section>

          <h2>

            ${
              flags.length

                ? flags.length +
                  " readings need review"

                : "No anomalies detected"
            }

          </h2>

          <p>

            ${high} above and

            ${flags.length - high} below
            the seasonal limits ·

            ${r.assessed} assessed ·

            ${r.missing} missing

          </p>

          <p>

            Limits use this city's historical
            quartiles and 1.5 × IQR.

            A flag alone cannot confirm
            a pollution event.

          </p>

        </section>

      ` +

      (

        flags.length

          ? plot(

              "Flagged days",

              "plot",

              "PM2.5 in µg/m³",

            ) +

            table(

              [

                "Day",

                "PM2.5",

                "Lower limit",

                "Upper limit",

              ],

              flags.map(([d, v, l, u]) => [

                d,

                fmt(v),

                fmt(l),

                fmt(u),

              ]),

            )

          : ""

      );

    if (flags.length) {

      chart(

        "plot",

        datesList,

        [

          [
            "Lower",
            rows.map((x) => x[2]),
          ],

          [
            "Upper",
            rows.map((x) => x[3]),
          ],

          [
            "Flagged",
            rows.map((x) =>
              x[4] ? x[1] : null,
            ),
          ],

        ],

      );

    }

  }

  // ====================================================
  // REPORT GENERATION
  // ====================================================

  else {

    const months = {};

    rows.forEach(([date, value]) => {

      const key = date.slice(0, 7);

      const values =
        (months[key] ??= []);

      if (value != null) {

        values.push(value);

      }

    });

    const means = Object.values(months)

      .map((values) =>

        values.length

          ? values.reduce(
              (a, b) => a + b,
              0,
            ) / values.length

          : null,

      );

    const peak = valid.find(
      (x) => x[1] === s.maximum,
    );

    const findings = `

      <p>

        ${fmt(s.count)} daily readings averaged

        <b>${fmt(s.mean)} µg/m³</b>.

        The peak was ${fmt(s.maximum)}
        on ${peak?.[0] ?? "—"}.

        ${flags.length} readings were flagged
        and ${r.missing} days had no data.

      </p>

    `;

    box.innerHTML =

      "<section><h2>Findings</h2>" +

      findings +

      "</section>" +

      plot(

        "Monthly mean PM2.5",

        "plot",

        "µg/m³ · Available days only",

      ) +

      '<div class="actions">' +

      button(

        "Download report",

        "download",

        'id="download"',

      ) +

      "</div>";

    chart(

      "plot",

      Object.keys(months),

      [["Mean", means]],

      true,

    );

    $("#download").onclick = () => {

      const graph = Object.keys(months)

        .map(

          (month, i) => `

            <div>

              ${month}

              <meter

                min="0"

                max="${Math.max(1, s.maximum)}"

                value="${means[i] ?? 0}"

              ></meter>

              ${fmt(means[i])}

            </div>

          `,

        )

        .join("");

      const html = `

        <!doctype html>

        <html lang="en">

        <head>

          <meta charset="utf-8">

          <meta
            name="viewport"
            content="width=device-width, initial-scale=1"
          >

          <title>
            AeroSense · ${city().city}
          </title>

          <style>

            body {

              font: 16px/1.6 system-ui;

              color: #153449;

              max-width: 960px;

              margin: 4% auto;

              padding: 20px;

            }

            h1, h2, b {

              color: #007971;

            }

            td, th {

              padding: 8px;

              border-bottom: 1px solid #cee;

              text-align: left;

            }

            .table {

              overflow: auto;

            }

            meter {

              width: 50%;

            }

          </style>

        </head>

        <body>

          <b>
            AEROSENSE AI · HISTORICAL REPORT
          </b>

          <h1>${city().city}</h1>

          ${dates}

          ${findings}

          <h2>Monthly PM2.5 · µg/m³</h2>

          ${graph}

          <h2>Statistics</h2>

          ${summary}

          <p>

            Weather in archive units.

            The last column gives Pearson correlation.

            Flags use seasonal 1.5 × IQR limits
            based on readings before 19 April 2024.

          </p>

          <details>

            <summary>Daily records</summary>

            ${table(

              [

                "Day",

                "PM2.5",

                "Review",

                "Temperature",

                "Humidity",

                "Wind",

                "Rain",

              ],

              rows.map(

                ([d, v, l, u, f, ...w]) => [

                  d,

                  fmt(v),

                  v == null

                    ? "Missing"

                    : f

                      ? "Flagged"

                      : "Normal",

                  ...w.map((x) => fmt(x)),

                ],

              ),

            )}

          </details>

        </body>

        </html>

      `;

      const a = document.createElement("a");

      a.href = URL.createObjectURL(

        new Blob(

          [html],

          {
            type: "text/html;charset=utf-8",
          },

        ),

      );

      a.download =

        city().city +

        "_" +

        first +

        "_" +

        last +

        ".html";

      a.click();

      setTimeout(

        () => URL.revokeObjectURL(a.href),

        5000,

      );

    };

  }

}

// ======================================================
// MACHINE LEARNING MODELS
// ======================================================

async function models() {

  main.innerHTML = `

    <h1>Model performance</h1>

    <form>

      ${picker()}

      <label>

        Daily model

        <select id="model">

          ${options(

            [

              "XGBoost + Weather",

              "Linear Regression",

            ].map((name) => [
              name,
              name,
            ]),

            selected,

          )}

        </select>

      </label>

    </form>

    <div id="result">${loading}</div>

  `;

  controls();

  $("#model").onchange = (e) => {

    selected = e.target.value;

    render();

  };

  const { score, pairs } = await api(

    "/api/models/" +

      cityId +

      "?mode=" +

      (

        selected === "Linear Regression"

          ? "linear"

          : "weather"

      ),

  );

  $("#result").innerHTML =

    "<h2>Next-day test · all 11 locations</h2>" +

    cards([

      [

        "MAE",

        fmt(+score.MAE),

        "wind",

        unit,

      ],

      [

        "RMSE",

        fmt(+score.RMSE),

        "activity",

        unit,

      ],

      [

        "R²",

        fmt(+score.R2, 3),

        "chart-line",

      ],

      [

        "Within 10%",

        fmt(+score.hit) + "%",

        "scan-line",

        "3,520 test cases",

      ],

    ]) +

    plot(

      city().city + " · actual and predicted",

      "plot",

      selected +

        " · 25 Jun 2025 – 30 Aug 2026 · µg/m³",

    );

  chart(

    "plot",

    pairs.map((x) => x[0]),

    [

      [

        "Actual",

        pairs.map((x) => x[1]),

      ],

      [

        "Predicted",

        pairs.map((x) => x[2]),

      ],

    ],

  );

}

// ======================================================
// UPDATED PROFESSIONAL SMOG FORECAST DESIGN
// ======================================================

function installSmogStyles() {

  if (document.getElementById("smog-design")) {
    return;
  }

  const style = document.createElement("style");

  style.id = "smog-design";

  style.textContent = `

    /* ============================================
       GLOBAL SMOG COMPONENT
       ============================================ */

    #result .wxRisk {

      --tone: #526477;
      --fill: #91a0af;

      display: grid;

      width: 100%;

      min-width: 0;

      max-width: 100%;

      box-sizing: border-box;

      gap: 6px;

      line-height: 1.35;

      white-space: normal;

      overflow-wrap: anywhere;

      font-variant-numeric: tabular-nums;

    }

    /* LOW */

    #result .wxRisk.band1 {

      --tone: #00634d;

      --fill: #17b58d;

    }

    /* MODERATE */

    #result .wxRisk.band2 {

      --tone: #845000;

      --fill: #e5a423;

    }

    /* HIGH */

    #result .wxRisk.band3 {

      --tone: #a83a0a;

      --fill: #f37340;

    }

    /* VERY HIGH */

    #result .wxRisk.band4 {

      --tone: #a21143;

      --fill: #e44975;

    }

    /* ============================================
       SMOG TYPOGRAPHY
       ============================================ */

    #result .wxRisk > span {

      display: block;

      min-width: 0;

      font-size: 12px;

      color: inherit;

      text-align: inherit;

      white-space: normal;

      overflow-wrap: anywhere;

    }

    #result .wxRisk .wxCaption {

      display: flex;

      justify-content: center;

      align-items: center;

      gap: 5px;

      font-weight: 650;

    }

    #result .wxCaption svg {

      width: 18px;

      height: 18px;

      min-width: 18px;

      color: var(--tone);

      flex-shrink: 0;

    }

    #result .wxRisk .wxLevel {

      font-weight: 800;

      color: var(--tone);

      font-size: 14px;

    }

    #result .wxRisk .wxValue {

      font-weight: 750;

      font-size: 13px;

    }

    /* ============================================
       ANIMATED PROGRESS BAR
       ============================================ */

    #result .wxRisk .wxTrack {

      display: block;

      width: 100%;

      height: 6px;

      min-height: 6px;

      border-radius: 10px;

      background: #153b4a18;

      overflow: hidden;

    }

    #result .wxTrack i {

      display: block;

      height: 100%;

      border-radius: inherit;

      background: var(--fill);

      animation: smogFill 0.65s ease-out both;

      transform-origin: left center;

    }

    @keyframes smogFill {

      from {

        transform: scaleX(0);

      }

      to {

        transform: scaleX(1);

      }

    }

    /* ============================================
       HOURLY WEATHER CARDS
       ============================================ */

    #result .tiles {

      gap: 12px;

      scrollbar-width: thin;

      scrollbar-color: #7bbcb3 #e8f2f1;

    }

    #result .tiles::-webkit-scrollbar {

      height: 7px;

    }

    #result .tiles::-webkit-scrollbar-track {

      background: #e8f2f1;

      border-radius: 20px;

    }

    #result .tiles::-webkit-scrollbar-thumb {

      background: #7bbcb3;

      border-radius: 20px;

    }

    #result .tiles .weatherDay {

      box-sizing: border-box;

      display: flex;

      flex-direction: column;

      align-items: center;

      justify-content: flex-start;

      flex: 0 0 152px;

      min-width: 0;

      height: auto;

      padding: 16px 12px;

      gap: 8px;

      white-space: normal;

      border-radius: 17px;

      scroll-snap-align: start;

      transition:

        background 0.25s ease,

        border-color 0.25s ease,

        box-shadow 0.25s ease;

    }

    #result .weatherDay .wxRisk {

      margin-top: auto;

      padding-top: 12px;

      border-top: 1px solid #153b4a22;

      text-align: center;

      grid-template-columns: minmax(0, 1fr);

    }

    #result .weatherDay .wxTrack {

      margin-top: 3px;

    }

    #result .weatherDay:hover {

      border-color: #0f9c8e;

      background: #eefaf7;

      box-shadow: 0 5px 15px #006d6614;

    }

    #result .weatherDay[aria-pressed="true"] {

      background: #ddf5ef;

      border-color: #008779;

      box-shadow: inset 0 0 0 1px #008779;

    }

    #result .weatherDay:focus-visible {

      outline: 3px solid #00877c;

      outline-offset: -4px;

    }

    /* ============================================
       MAIN WEATHER DASHBOARD
       ============================================ */

    #weatherHero .airfacts {

      display: grid;

      grid-template-columns:
        repeat(3, minmax(0, 1fr));

      gap: 14px;

      min-width: 0;

    }

    #weatherHero .airfacts > span:not(.wxRisk) {

      display: flex;

      justify-content: center;

      align-items: center;

      flex-wrap: wrap;

      gap: 6px;

      min-width: 0;

      text-align: center;

    }

    /* ============================================
       MAIN SMOG DASHBOARD
       ============================================ */

    #weatherHero .airfacts .wxRisk {

      grid-column: 1 / -1;

      grid-template-columns:
        minmax(0, 1fr) auto;

      padding: 13px 16px;

      background: #00182e80;

      border: 1px solid #ffffff26;

      border-radius: 14px;

      color: white;

      text-align: left;

      align-items: center;

    }

    #weatherHero .wxRisk .wxCaption {

      justify-content: flex-start;

      color: #e1efff;

    }

    #weatherHero .wxRisk svg {

      color: var(--fill);

    }

    #weatherHero .wxRisk .wxLevel {

      color: white;

      text-align: right;

    }

    #weatherHero .wxRisk .wxValue {

      font-size: 17px;

      font-weight: 800;

    }

    #weatherHero .wxRisk .wxExtra {

      color: #d4ecf6;

      text-align: right;

    }

    #weatherHero .wxRisk .wxTrack {

      grid-column: 1 / -1;

      background: #ffffff30;

    }

    /* ============================================
       DAILY FORECAST LIST
       ============================================ */

    #result .tiles.wxDailyList {

      display: grid;

      grid-template-columns: minmax(0, 1fr);

      gap: 9px;

      overflow: visible;

      scroll-snap-type: none;

    }

    #result .tiles.wxDailyList .weatherDay {

      display: grid;

      width: 100%;

      grid-template-columns:

        110px

        56px

        120px

        70px

        90px

        minmax(0, 1fr);

      padding: 14px 18px;

      gap: 12px;

      justify-items: center;

      align-items: center;

    }

    #result .wxDailyList .weatherDay > b:first-child {

      justify-self: start;

    }

    #result .weatherDay .wxRisk.wxDay {

      margin: 0;

      padding: 0 0 0 16px;

      text-align: left;

      border-top: 0;

      border-left: 1px solid #153b4a25;

      grid-template-columns:
        minmax(0, 1fr) auto;

      align-items: center;

    }

    #result .wxDay .wxCaption {

      justify-content: flex-start;

    }

    #result .wxDay .wxLevel,
    #result .wxDay .wxExtra {

      text-align: right;

    }

    #result .wxDay .wxTrack {

      grid-column: 1 / -1;

    }

    /* ============================================
       FORECAST INFORMATION
       ============================================ */

    #result .wxInformation {

      margin-top: 18px;

      padding-top: 14px;

      border-top: 1px solid #dce8e8;

      color: #58727d;

      font-size: 12px;

      line-height: 1.6;

    }

    #result .wxInformation a {

      color: #007970;

      text-decoration: none;

    }

    #result .wxInformation details {

      margin-top: 8px;

    }

    #result .wxInformation summary {

      cursor: pointer;

      color: #007970;

      font-size: 12px;

      font-weight: 750;

    }

    /* ============================================
       TABLET RESPONSIVE DESIGN
       ============================================ */

    @media (max-width: 960px) {

      #result .tiles.wxDailyList .weatherDay {

        grid-template-columns:
          1fr 1fr 1fr;

        gap: 8px;

        padding: 14px;

      }

      #result .weatherDay .wxRisk.wxDay {

        grid-column: 1 / -1;

        border-left: 0;

        border-top: 1px solid #153b4a25;

        padding: 12px 0 0;

      }

      #result .wxDailyList .weatherDay > b:first-child {

        grid-column: 1 / 3;

      }

      #result .wxDailyList .weatherDay > strong {

        font-size: 14px;

      }

    }

    /* ============================================
       MOBILE RESPONSIVE DESIGN
       ============================================ */

    @media (max-width: 540px) {

      #weatherHero .airfacts {

        gap: 8px;

        padding: 10px;

      }

      #weatherHero .airfacts > span:not(.wxRisk) {

        flex-direction: column;

        font-size: 11px;

      }

      #weatherHero .airfacts .wxRisk {

        padding: 12px;

        grid-template-columns:
          minmax(0, 1fr) auto;

      }

      #weatherHero .wxRisk .wxExtra {

        grid-column: 1 / -1;

        text-align: left;

      }

      #result .tiles .weatherDay {

        flex-basis: 138px;

      }

      #result .wxDailyList .weatherDay > .aq {

        padding: 4px 6px;

        font-size: 11px;

      }

      #result .wxRisk .wxLevel {

        font-size: 13px;

      }

      #result .wxRisk .wxCaption {

        font-size: 11px;

      }

    }

    @media (prefers-reduced-motion: reduce) {

      #result .wxTrack i {

        animation: none;

      }

      #result .weatherDay {

        transition: none;

      }

    }

  `;

  document.head.appendChild(style);

}

// ======================================================
// SMOG RISK COMPONENT
// ======================================================

function smogBadge(
  row,
  daily,
  hero = false,
) {

  const value = row.smogRisk;

  const valid =

    Number.isFinite(value) &&

    value >= 0 &&

    value <= 100;

  // Risk classification

  const band =

    !valid

      ? 0

      : value < 25

        ? 1

        : value < 50

          ? 2

          : value < 75

            ? 3

            : 4;

  const level = [

    "No data",

    "Low",

    "Moderate",

    "High",

    "Very high",

  ][band];

  // Daily high-risk hours

  const hours = row.smogHours;

  const full =

    valid &&

    Number.isInteger(hours) &&

    hours >= 0 &&

    hours <= 24;

  const byHours = daily && !hero;

  // Hourly cards display the risk score.
  // Daily cards display high-risk hours.

  const width = byHours

    ? full

      ? (hours / 24) * 100

      : 0

    : valid

      ? value

      : 0;

  // Visibility

  const visibility =

    Number.isFinite(row.visibility)

      ? fmt(row.visibility / 1000, 1) + " km"

      : "—";

  const details = [];

  if (daily) {

    details.push(

      full

        ? hours + "h / 24h high+"

        : "Hours —",

    );

  }

  if (hero) {

    details.push(

      (

        daily

          ? "Min visibility "

          : "Visibility "

      ) + visibility,

    );

  }

  return `

    <span
      class="wxRisk band${band}${
        byHours ? " wxDay" : ""
      }"
    >

      <span class="wxCaption">

        ${icon("cloud-fog")}

        ${
          daily
            ? "Smog peak"
            : "Smog risk"
        }

      </span>

      <span class="wxLevel">

        ${level}

      </span>

      <span class="wxValue">

        ${
          valid
            ? fmt(value, 1) + "/100"
            : "—"
        }

      </span>

      ${
        details.length

          ? `<span class="wxExtra">

               ${details.join(" · ")}

             </span>`

          : ""
      }

      <span
        class="wxTrack"
        aria-hidden="true"
      >

        <i style="width:${width}%"></i>

      </span>

    </span>

  `;

}

// ======================================================
// WEATHER AND AIR QUALITY FORECAST
// ======================================================

async function forecasts() {

  installSmogStyles();

  const daily = mode === "day";

  main.innerHTML = `

    <div class="row mast">

      <h1>Air & weather</h1>

      ${picker()}

    </div>

    <div id="result">

      ${loading}

    </div>

  `;

  controls();

  const key =

    selected === "Linear Regression"

      ? "linear"

      : "weather";

  // Retrieve updated forecast data

  const data = await api(

    "/api/outlook/" +

      cityId +

      "?mode=" +

      key +

      "&refresh=" +

      !!forceFeed,

  );

  forceFeed = false;

  const box = $("#result");

  const rows = daily

    ? data.days.slice(0, spanDays)

    : data.hours;

  // ====================================================
  // HOURLY AND DAILY TITLES
  // ====================================================

  const title = (row, i) =>

    daily

      ? i === 0

        ? "Today"

        : dayName(row.date)

      : i === 0

        ? "Now"

        : row.time.slice(11);

  // ====================================================
  // MISSING DATA HANDLING
  // ====================================================

  const missing = rows.every(

    (r) =>

      r.temp == null &&

      r.pm == null &&

      r.pm25 == null,

  );

  const status = missing

    ? "Forecast unavailable. Retry"

    : (

        data.cached

          ? "Cached · "

          : "Retrieved "

      ) +

      data.retrieved.slice(11, 16) +

      " PKT";

  // ====================================================
  // FORECAST PAGE STRUCTURE
  // ====================================================

  box.innerHTML = `

    <div class="row switch">

      <div class="tabs">

        <button
          id="hour"
          aria-pressed="${!daily}"
        >

          Hourly

        </button>

        <button
          id="day"
          aria-pressed="${daily}"
        >

          Daily

        </button>

      </div>

      <button
        id="refresh"
        class="soft"
        title="Refresh forecast"
      >

        ${status}

        ${icon("refresh-cw")}

      </button>

    </div>

    ${
      missing

        ? `

          <div class="wxInformation">

            Forecast data is currently unavailable.
            Check your internet connection and refresh.

          </div>

        `

        : `

          <div
            id="weatherHero"
            aria-live="polite"
          ></div>

          <div class="row timebar">

            <h2>

              ${daily
                ? "Daily outlook"
                : "Next 24 hours"}

            </h2>

            ${
              daily

                ? `

                  <label>

                    Days

                    <input

                      type="number"

                      value="${spanDays}"

                      min="1"

                      max="15"

                      id="days"

                    >

                  </label>

                `

                : ""
            }

          </div>

          <div class="tiles ${
            daily ? "wxDailyList" : ""
          }">

            ${rows

              .map(

                (r, i) => `

                  <button

                    type="button"

                    class="weatherDay"

                    data-slot="${i}"

                  >

                    <b>

                      ${title(r, i)}

                    </b>

                    <span class="sky">

                      ${symbolWeather(r, i)}

                    </span>

                    <strong>

                      ${
                        daily

                          ? pretty(r.high, "°") +

                            " / " +

                            pretty(r.low, "°")

                          : pretty(r.temp, "°C")
                      }

                    </strong>

                    <span>

                      ${icon("cloud-rain")}

                      ${pretty(r.prob, "%")}

                    </span>

                    <b class="aq">

                      AQI${daily ? "*" : ""}

                      ${pretty(r.aqi)}

                    </b>

                    ${smogBadge(r, daily)}

                  </button>

                `,

              )

              .join("")}

          </div>

        `
    }

    <div class="wxInformation">

      <a
        href="https://open-meteo.com/"
        target="_blank"
        rel="noopener noreferrer"
      >

        Open-Meteo

      </a>

      · CAMS · Pakistan Standard Time

      ${
        daily

          ? " · *Estimated PM2.5 AQI"

          : " · Hourly weather and air quality"
      }

      <details>

        <summary>

          About forecast and smog risk

        </summary>

        <p>

          Smog risk is an estimated environmental
          index from 0 to 100 using PM2.5,
          visibility, humidity and wind speed.

        </p>

        <p>

          Low below 25 · Moderate 25–49.9 ·
          High 50–74.9 · Very high 75–100.

        </p>

        <p>

          Daily smog scores show the highest hourly
          risk. Daily progress bars represent the
          number of hours with a risk score of 50
          or above.

        </p>

        <p>

          Daily summaries use complete calendar days
          in Pakistan time. The air quality forecast
          generally covers up to five days.

        </p>

        <p>

          This index is not a calibrated probability
          or an official smog warning.
          Missing values appear as —.

        </p>

        ${
          daily

            ? `<p>

                Daily rain chance shows the highest
                hourly precipitation probability.

                Daily PM2.5 estimates use the selected
                model when sufficient data is available.

              </p>`

            : ""
        }

      </details>

    </div>

  `;

  // ====================================================
  // MANUAL REFRESH BUTTON
  // ====================================================

  $("#refresh").onclick = () => {

    forceFeed = true;

    render();

  };

  // ====================================================
  // HOURLY AND DAILY SWITCH
  // ====================================================

  for (const m of ["hour", "day"]) {

    $("#" + m).onclick = () => {

      if (mode !== m) {

        mode = m;

        chosenSlot = null;

        render();

      }

    };

  }

  // ====================================================
  // DAILY FORECAST RANGE
  // ====================================================

  if ($("#days")) {

    $("#days").onchange = (e) => {

      if (

        e.target.value &&

        e.target.reportValidity()

      ) {

        spanDays = +e.target.value;

        render();

      } else {

        e.target.value = spanDays;

      }

    };

  }

  // ====================================================
  // AUTOMATIC REFRESH
  // ====================================================

  const timer = setInterval(

    () => {

      if (!document.hidden) {

        render();

      }

    },

    missing ? 60000 : 900000,

  );

  // ====================================================
  // PAKISTAN LOCAL HOUR CHECK
  // ====================================================

  const rollover = () => {

    if (

      !document.hidden &&

      data.hours?.[0]?.time &&

      data.hours[0].time.slice(0, 13) !==

        new Date(

          Date.now() + 18000000,

        )

          .toISOString()

          .slice(0, 13)

    ) {

      render();

    }

  };

  const clock = setInterval(

    rollover,

    30000,

  );

  document.addEventListener(

    "visibilitychange",

    rollover,

  );

  cleanup = () => {

    clearInterval(timer);

    clearInterval(clock);

    document.removeEventListener(

      "visibilitychange",

      rollover,

    );

  };

  if (missing) {

    return;

  }

  // ====================================================
  // SELECTED FORECAST INFORMATION
  // ====================================================

  function focus(i) {

    const r = rows[i];

    if (!r) return;

    const s = sky(r);

    const hero = $("#weatherHero");

    chosenSlot = i

      ? (r.time ?? r.date)

      : null;

    const name = daily

      ? r.source === "course"

        ? r.method

        : r.source === "provider"

          ? "Provider average"

          : "No air estimate"

      : "CAMS forecast";

    const when = daily

      ? dayName(r.date)

      : dayName(r.time.slice(0, 10)) +

        " · " +

        r.time.slice(11) +

        " PKT";

    // ==================================================
    // WEATHER THEME
    // ==================================================

    hero.className =

      r.light === 0

        ? "night"

        : r.code >= 45

          ? "wet"

          : "";

    document

      .querySelectorAll(".weatherDay")

      .forEach((b, j) =>

        b.setAttribute(

          "aria-pressed",

          i === j,

        ),

      );

    // ==================================================
    // MAIN WEATHER HERO
    // ==================================================

    hero.innerHTML = `

      <svg

        class="ridge"

        viewBox="0 0 1200 200"

        preserveAspectRatio="none"

        aria-hidden="true"

      >

        <path

          fill="#a1e2da"

          opacity=".28"

          d="M0 121 105 87 168 99 332 27 395 62 450 41 670 130 804 70 870 92 1024 25 1200 108V200H0Z"

        />

        <path

          fill="#186581"

          opacity=".7"

          d="M0 80 210 146 355 90 520 141 660 81 864 140 1012 67 1200 99V200H0Z"

        />

        <path

          fill="#053853"

          d="M0 104 Q120 94 320 143 T740 150 Q1030 39 1200 130V200H0Z"

        />

      </svg>

      <div class="conditions">

        <div>

          <small>

            ${city().city} · ${when}

          </small>

          <div class="temperature">

            ${pretty(r.temp, "°C", 1)}

          </div>

          <b>

            ${s[1]}

          </b>

          <p>

            ${
              daily

                ? "Daily mean · High " +

                  pretty(r.high, "°") +

                  " / Low " +

                  pretty(r.low, "°")

                : "Hourly forecast"
            }

          </p>

        </div>

        <div class="bigsky">

          ${symbolWeather(r, "hero")}

        </div>

      </div>

      <!-- AIR QUALITY INFORMATION -->

      <div class="airbox">

        <small>

          ${
            daily

              ? "PM2.5 AQI*"

              : "US AQI"
          }

        </small>

        <h2>

          ${pretty(r.aqi)}

          ·

          ${quality(r.aqi)}

        </h2>

        <p>

          PM2.5　

          ${pretty(

            daily ? r.pm25 : r.pm,

            " µg/m³",

            1,

          )}

          <br>

          ${name}

        </p>

      </div>

      <!-- WEATHER METRICS -->

      <div class="airfacts">

        <span>

          ${icon("cloud-rain")}

          Rain chance

          <b>

            ${pretty(r.prob, "%")}

          </b>

        </span>

        <span>

          ${icon("cloud-fog")}

          Humidity

          <b>

            ${pretty(r.humidity, "%")}

          </b>

        </span>

        <span>

          ${icon("wind")}

          Wind

          <b>

            ${pretty(r.wind, " km/h", 1)}

          </b>

        </span>

        <!-- PROFESSIONAL SMOG RISK COMPONENT -->

        ${smogBadge(r, daily, true)}

      </div>

    `;

  }

  // ====================================================
  // RESTORE SELECTED FORECAST
  // ====================================================

  const matching = rows.findIndex(

    (r) =>

      (r.time ?? r.date) === chosenSlot,

  );

  focus(Math.max(0, matching));

  if (matching > 0 && !daily) {

    const tile = document.querySelectorAll(

      ".weatherDay",

    )[matching];

    if (tile) {

      tile.parentElement.scrollLeft =

        tile.offsetLeft -

        tile.parentElement.offsetLeft;

    }

  }

  // ====================================================
  // FORECAST CARD CLICK EVENTS
  // ====================================================

  document

    .querySelectorAll(".weatherDay")

    .forEach((card, index) => {

      card.onclick = () => {

        focus(index);

        $("#weatherHero").scrollIntoView({

          block: "nearest",

          behavior: matchMedia(
            "(prefers-reduced-motion: reduce)",
          ).matches
            ? "auto"
            : "smooth",

        });

      };

    });

}

// ======================================================
// INITIALIZE AEROSENSE AI
// ======================================================

render();

// ======================================================
// END OF COMPLETE APP.JS
// ======================================================