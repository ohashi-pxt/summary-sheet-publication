import { createSingleSelectDropdown } from "./singleSelectDropdown.js";

const data = JSON.parse(
  document.getElementById("publication-data").textContent,
);

const METRICS = ["rmse", "mae", "me"];

const ROLE_ORDER = [
  "proposed",
  "comparison_1",
  "comparison_2",
  "benchmark_1",
  "benchmark_2",
];

const rootStyle = getComputedStyle(document.documentElement);

function getToken(name) {
  return rootStyle.getPropertyValue(name).trim();
}

const ROLE_STYLES = {
  proposed: {
    label: "Proposed",
    color: getToken("--color-accent"),
    width: 2.8,
    dash: "solid",
  },
  comparison_1: {
    label: "Comparison 1",
    color: getToken("--color-chart-comparison"),
    width: 1.8,
    dash: [12, 5],
  },
  comparison_2: {
    label: "Comparison 2",
    color: getToken("--color-chart-comparison"),
    width: 1.8,
    dash: [3, 4],
  },
  benchmark_1: {
    label: "Benchmark 1",
    color: getToken("--color-chart-benchmark"),
    width: 2,
    dash: [12, 5],
  },
  benchmark_2: {
    label: "Benchmark 2",
    color: getToken("--color-chart-benchmark"),
    width: 2,
    dash: [3, 4],
  },
};

const state = {
  weatherElementId: data.weather_elements[0]?.id,
  primaryMetric: "rmse",
  selectedRoles: new Set(),
  filterOpen: false,
};

const chartInstances = new Map();

const mobileMedia = window.matchMedia("(max-width: 767px)");

const tileGrid = document.getElementById("tile-grid");
const chartGrid = document.getElementById("chart-grid");

// =========================================================
// Data Access
// =========================================================

function getWeatherElement() {
  const element = data.weather_elements.find(
    (item) => item.id === state.weatherElementId,
  );

  if (!element) {
    throw new Error("Weather Element not found.");
  }

  return element;
}

function getOrderedModels() {
  const models = getWeatherElement().models;

  return ROLE_ORDER.map((role) =>
    models.find((model) => model.role === role),
  ).filter(Boolean);
}

function getModelByRole(role) {
  return getOrderedModels().find((model) => model.role === role);
}

function formatNumber(value, digits = 3) {
  return Number.isFinite(value) ? value.toFixed(digits) : "N/A";
}

function escapeHtml(value) {
  return String(value ?? "").replace(
    /[&<>"']/g,
    (char) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[char],
  );
}

// =========================================================
// Improvement
// =========================================================

function calculateImprovement(value, benchmark) {
  if (!Number.isFinite(value) || !Number.isFinite(benchmark)) {
    return null;
  }

  // ME: compare the magnitude of bias for this prototype.
  const modelValue = state.primaryMetric === "me" ? Math.abs(value) : value;

  const benchmarkValue =
    state.primaryMetric === "me" ? Math.abs(benchmark) : benchmark;

  if (benchmarkValue === 0) {
    return null;
  }

  return (1 - modelValue / benchmarkValue) * 100;
}

function formatImprovement(value) {
  if (!Number.isFinite(value)) {
    return "N/A";
  }

  const rounded = Number(value.toFixed(1));

  const prefix = rounded > 0 ? "+" : "";

  return `${prefix}${rounded.toFixed(1)}%`;
}

// =========================================================
// Tiles / Shared Legend
// =========================================================

function createLineSample(style) {
  const dashAttribute = Array.isArray(style.dash)
    ? `stroke-dasharray="${style.dash.join(" ")}"`
    : "";

  return `
    <svg
      class="line-sample"
      viewBox="0 0 44 14"
      aria-hidden="true"
    >
      <line
        x1="2"
        y1="7"
        x2="42"
        y2="7"
        stroke="${style.color}"
        stroke-width="${style.width}"
        stroke-linecap="butt"
        ${dashAttribute}
      />
    </svg>
  `;
}

function createBenchmarkRow(model, benchmarkRole, label) {
  if (model.role === benchmarkRole) {
    return `
            <span class="tile-value-row">
                <span>${label}</span>
                <span>—</span>
            </span>
        `;
  }

  const metric = state.primaryMetric;
  const benchmark = getModelByRole(benchmarkRole);

  const value = calculateImprovement(
    model.overall[metric],
    benchmark?.overall[metric],
  );

  let className = "";

  if (Number.isFinite(value)) {
    if (value > 0) {
      className = "is-positive";
    } else if (value < 0) {
      className = "is-negative";
    }
  }

  return `
        <span class="tile-value-row">
            <span>${label}</span>
            <span class="${className}">
                ${formatImprovement(value)}
            </span>
        </span>
    `;
}

function createTile(model) {
  const style = ROLE_STYLES[model.role];
  const metric = state.primaryMetric;
  const unit = getWeatherElement().unit;

  const secondaryMetrics = METRICS.filter((item) => item !== metric);

  const secondaryHtml = secondaryMetrics
    .map(
      (item) => `
        <span>
          ${item.toUpperCase()}
          ${formatNumber(model.overall[item])}
        </span>
      `,
    )
    .join("");

  const button = document.createElement("button");

  button.type = "button";
  button.className = "metric-tile";
  button.dataset.role = model.role;

  button.setAttribute(
    "aria-pressed",
    String(state.selectedRoles.has(model.role)),
  );

  button.innerHTML = `
    <span class="tile-role">
      ${style.label}
    </span>

    <span class="tile-experiment">
      ${createLineSample(style)}

      <span class="tile-experiment-name">
        ${escapeHtml(model.experiment_name)}
      </span>
    </span>

    <span class="tile-primary-label">
      ${metric.toUpperCase()} (${escapeHtml(unit)})
    </span>

    <span class="tile-primary-value">
      ${formatNumber(model.overall[metric])}
    </span>

    <span
      class="tile-comparisons"
      title="${
        metric === "me"
          ? "Improvement in absolute bias"
          : "Relative metric improvement"
      }"
    >
      ${createBenchmarkRow(model, "benchmark_1", "vs B1")}

      ${createBenchmarkRow(model, "benchmark_2", "vs B2")}
    </span>

    <span class="tile-secondary">
      ${secondaryHtml}
    </span>
  `;

  button.addEventListener("click", () => {
    toggleModelSelection(model.role);
  });

  return button;
}

function renderTiles() {
  const tiles = getOrderedModels().map(createTile);

  tileGrid.replaceChildren(...tiles);
}

function updateTileSelection() {
  for (const tile of tileGrid.querySelectorAll(".metric-tile")) {
    tile.setAttribute(
      "aria-pressed",
      String(state.selectedRoles.has(tile.dataset.role)),
    );
  }
}

function toggleModelSelection(role) {
  if (state.selectedRoles.has(role)) {
    state.selectedRoles.delete(role);
  } else {
    state.selectedRoles.add(role);
  }

  updateTileSelection();
  updateChartSelection();
}

// =========================================================
// Chart Style
// =========================================================

function getSeriesStyle(role) {
  const style = ROLE_STYLES[role];

  const hasSelection = state.selectedRoles.size > 0;
  const isSelected = state.selectedRoles.has(role);

  const opacity = !hasSelection || isSelected ? 1 : 0.18;

  const baseZ = role === "proposed" ? 5 : 2;

  return {
    z: isSelected ? baseZ + 10 : baseZ,

    lineStyle: {
      color: style.color,
      width: style.width,
      type: style.dash,
      opacity,
    },

    itemStyle: {
      color: style.color,
      opacity,
    },
  };
}

function buildSeries(chartDefinition) {
  return getOrderedModels().map((model) => {
    const values = model.groups[chartDefinition.id][state.primaryMetric];

    return {
      id: model.role,
      name: model.experiment_name,

      type: "line",

      data: values,
      smooth: false,

      symbol: "none",
      showSymbol: false,

      connectNulls: false,

      emphasis: {
        disabled: true,
      },

      ...getSeriesStyle(model.role),
    };
  });
}

// =========================================================
// Tooltip
// =========================================================

function formatTooltip(params) {
  const items = Array.isArray(params) ? [...params] : [params];

  if (items.length === 0) {
    return "";
  }

  items.sort((left, right) => left.seriesIndex - right.seriesIndex);

  const groupValue = items[0].axisValueLabel ?? items[0].name;

  const metric = state.primaryMetric.toUpperCase();
  const unit = getWeatherElement().unit;
  const models = getOrderedModels();

  const rows = items
    .map((item) => {
      const model = models[item.seriesIndex];
      const style = ROLE_STYLES[model?.role];

      const lineSample = style ? createLineSample(style) : "";

      return `
        <tr>
          <td>
            <span class="chart-tooltip-series">
              ${lineSample}

              <span class="chart-tooltip-name">
                ${escapeHtml(item.seriesName)}
              </span>
            </span>
          </td>

          <td>
            ${formatNumber(item.value, 6)}
          </td>
        </tr>
      `;
    })
    .join("");

  return `
    <strong>
      Group Value: ${escapeHtml(groupValue)}
    </strong>

    <div style="margin: 6px 0">
      ${metric} (${escapeHtml(unit)})
    </div>

    <table class="chart-tooltip-table">
      <tbody>
        ${rows}
      </tbody>
    </table>
  `;
}

// =========================================================
// ECharts
// =========================================================

function buildChartOption(chartDefinition) {
  const element = getWeatherElement();

  return {
    animation: false,

    textStyle: {
      fontFamily: getToken("--font-family"),
      color: getToken("--color-text"),
      fontSize: 11,
    },

    legend: {
      show: false,
    },

    toolbox: {
      show: false,
    },

    grid: {
      top: 26,
      right: 14,
      bottom: 14,
      left: 14,
      containLabel: true,
    },

    tooltip: {
      trigger: "axis",
      renderMode: "html",
      confine: true,

      backgroundColor: "#ffffff",
      borderColor: getToken("--color-border"),
      borderWidth: 1,
      padding: 10,

      textStyle: {
        color: getToken("--color-text"),
        fontSize: 12,
      },

      extraCssText: `
                max-width: calc(100vw - 28px);
                white-space: normal;
            `,

      axisPointer: {
        type: "line",
        lineStyle: {
          color: getToken("--color-border"),
        },
      },

      formatter: formatTooltip,
    },

    xAxis: {
      type: "category",
      boundaryGap: false,

      data: chartDefinition.labels,

      axisLabel: {
        hideOverlap: true,
        color: getToken("--color-muted"),
      },

      axisLine: {
        lineStyle: {
          color: getToken("--color-border"),
        },
      },

      axisTick: {
        show: false,
      },
    },

    yAxis: {
      type: "value",

      name: `${state.primaryMetric.toUpperCase()} ` + `(${element.unit})`,

      nameTextStyle: {
        fontSize: 11,
      },

      scale: true,

      axisLabel: {
        color: getToken("--color-muted"),
      },

      splitLine: {
        lineStyle: {
          color: getToken("--color-border"),
        },
      },
    },

    series: buildSeries(chartDefinition),
  };
}

const chartResizeObserver = new ResizeObserver((entries) => {
  for (const entry of entries) {
    const chart = chartInstances.get(entry.target.dataset.chartId);

    if (chart && entry.contentRect.width > 0) {
      chart.resize();
    }
  }
});

function disposeCharts() {
  chartResizeObserver.disconnect();

  for (const chart of chartInstances.values()) {
    chart.dispose();
  }

  chartInstances.clear();
}

function renderCharts() {
  disposeCharts();

  chartGrid.replaceChildren();

  const charts = getWeatherElement().charts;

  for (const definition of charts) {
    const card = document.createElement("article");
    card.className = "chart-card";

    const title = document.createElement("h2");
    title.className = "chart-title";
    title.textContent = definition.title;

    const container = document.createElement("div");

    container.className = "chart-container";
    container.dataset.chartId = definition.id;

    card.append(title, container);
    chartGrid.append(card);

    const chart = window.echarts.init(container, null, { renderer: "canvas" });

    chart.setOption(buildChartOption(definition));

    chartInstances.set(definition.id, chart);

    chartResizeObserver.observe(container);
  }
}

function updateChartMetrics() {
  for (const definition of getWeatherElement().charts) {
    const chart = chartInstances.get(definition.id);

    chart?.setOption(buildChartOption(definition), { notMerge: true });
  }
}

function updateChartSelection() {
  const seriesStyles = getOrderedModels().map((model) => ({
    id: model.role,

    ...getSeriesStyle(model.role),
  }));

  for (const chart of chartInstances.values()) {
    chart.setOption({
      series: seriesStyles,
    });
  }
}

// =========================================================
// Status
// =========================================================

function renderStatus() {
  document.getElementById("current-weather").textContent =
    getWeatherElement().label;

  document.getElementById("current-metric").textContent =
    state.primaryMetric.toUpperCase();

  const snapshot = document.getElementById("snapshot-at");

  snapshot.dateTime = data.snapshot_at;

  snapshot.textContent =
    data.snapshot_at.slice(0, 16).replace("T", " ") + " JST";

  snapshot.title = "Snapshot as of: " + data.snapshot_at;
}

// =========================================================
// Filters
// =========================================================

function onWeatherElementChange(value) {
  if (value === state.weatherElementId) {
    return;
  }

  state.weatherElementId = value;
  state.selectedRoles.clear();

  renderStatus();
  renderTiles();
  renderCharts();
}

function onPrimaryMetricChange(value) {
  if (value === state.primaryMetric) {
    return;
  }

  state.primaryMetric = value;

  renderStatus();
  renderTiles();
  updateChartMetrics();
}

function initializeSelect(containerId, label, items, value, onChange) {
  const container = document.getElementById(containerId);

  createSingleSelectDropdown({
    container,
    items,
    value,

    onChange(nextValue) {
      onChange(nextValue);

      const toggle = container.querySelector(".single-select-dropdown-toggle");

      const selected = items.find((item) => item.value === nextValue);

      toggle.setAttribute(
        "aria-label",
        `${label}: ${selected?.label ?? nextValue}`,
      );

      toggle.focus();
    },
  });

  const toggle = container.querySelector(".single-select-dropdown-toggle");

  const selected = items.find((item) => item.value === value);

  toggle.setAttribute("aria-label", `${label}: ${selected?.label ?? value}`);
}

function initializeFilters() {
  initializeSelect(
    "weather-control",
    "Weather Element",

    data.weather_elements.map((element) => ({
      value: element.id,
      label: element.label,
    })),

    state.weatherElementId,
    onWeatherElementChange,
  );

  initializeSelect(
    "metric-control",
    "Primary Metric",

    METRICS.map((metric) => ({
      value: metric,
      label: metric.toUpperCase(),
    })),

    state.primaryMetric,
    onPrimaryMetricChange,
  );
}

// =========================================================
// Sidebar / Responsive Navigation
// =========================================================

function setFilterOpen(open, restoreFocus = true) {
  state.filterOpen = open;

  const sidebar = document.getElementById("filter-sidebar");
  const layout = document.getElementById("layout");
  const backdrop = document.getElementById("sidebar-backdrop");
  const toggle = document.getElementById("filter-toggle");

  const mobileOpen = mobileMedia.matches && open;

  sidebar.hidden = !open;

  layout.classList.toggle("filter-open", open);

  backdrop.hidden = !mobileOpen;

  document.body.classList.toggle("mobile-filter-open", mobileOpen);

  toggle.setAttribute("aria-expanded", String(open));

  // Disable background interaction while the mobile drawer is open.
  for (const id of ["header", "toolbar", "summary"]) {
    document.getElementById(id).inert = mobileOpen;
  }

  if (mobileOpen) {
    document.getElementById("close-filter").focus();
  } else if (!open && restoreFocus) {
    toggle.focus();
  }
}

function updateResponsiveLayout() {
  setFilterOpen(false, state.filterOpen);
}

function initializeNavigation() {
  document.getElementById("filter-toggle").addEventListener("click", () => {
    setFilterOpen(!state.filterOpen);
  });

  document.getElementById("close-filter").addEventListener("click", () => {
    setFilterOpen(false);
  });

  document.getElementById("sidebar-backdrop").addEventListener("click", () => {
    setFilterOpen(false);
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && state.filterOpen && !event.defaultPrevented) {
      setFilterOpen(false);
    }
  });

  mobileMedia.addEventListener("change", updateResponsiveLayout);

  updateResponsiveLayout();
}

// =========================================================
// Initialize
// =========================================================

function initialize() {
  if (!window.echarts) {
    throw new Error("ECharts could not be loaded.");
  }

  initializeFilters();
  initializeNavigation();

  renderStatus();
  renderTiles();
  renderCharts();
}

function startDashboard() {
  const root = document.documentElement;

  // Do not initialize if a required resource failed to load.
  if (root.dataset.dashboardState === "error") {
    return;
  }

  try {
    initialize();

    if (root.dataset.dashboardState !== "error") {
      root.dataset.dashboardState = "ready";
    }
  } catch (error) {
    console.error(error);

    root.dataset.dashboardState = "error";
  }
}

startDashboard();
