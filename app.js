/* Dublin Sustainable Mobility Study — Offline Interactive Frontend (MIT Licence) */
(function () {
  "use strict";

  const SVG_NS = "http://www.w3.org/2000/svg";
  const FONT_SANS = '"IBM Plex Sans", -apple-system, sans-serif';
  const FONT_MONO = '"IBM Plex Mono", monospace';
  const GRID_HAIRLINE = "#e4ded0";
  const AXIS_INK = "#43484f";
  const ACCENT_GREEN = "#0f4c3a";
  const INK_PRIMARY = "#17191c";

  const PLAY_SVG =
    '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true"><polygon points="4,2.5 13,8 4,13.5" fill="currentColor"/></svg>';
  const PAUSE_SVG =
    '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true"><rect x="3.5" y="2.5" width="3" height="11" fill="currentColor"/><rect x="9.5" y="2.5" width="3" height="11" fill="currentColor"/></svg>';

  const MODE_META = {
    sust: { label: "Sustainable (Walk + Cycle + PT)", levelPrefix: "su", chgMid: "su" },
    active: { label: "Active Travel (Walk + Cycle)", levelPrefix: "ac", chgMid: "ac" },
    pt: { label: "Public Transport (Bus + Rail/Tram)", levelPrefix: "pt", chgMid: "pt" },
    walk: { label: "Walking (On Foot)", levelPrefix: "w", chgMid: "w" },
    cycle: { label: "Cycling (Bicycle)", levelPrefix: "c", chgMid: "c" },
    bus: { label: "Bus / Minibus / Coach", levelPrefix: "b", chgMid: "b" },
    rail: { label: "Rail / DART / Luas", levelPrefix: "r", chgMid: "r" },
    car: { label: "Car Driver", levelPrefix: "cd", chgMid: "cd" },
  };

  const state = {
    eds: null,
    la: null,
    counters: null,
    meta: null,
    period: "chg_11_22",
    mode: "sust",
    layer: "choropleth",
    selectedEdId: null,
    selectedCounterId: "grove_road_totem",
    sliderYear: 2025,
    showInclTaxi: true,
    playTimer: null,
    sortCol: "d_su_11_22",
    sortAsc: false,
    triFilter: "ALL",
  };

  let map = null;
  let edLayer = null;
  let laLayer = null;
  let counterLayer = null;
  let labelLayer = null;
  const edFeatureLayers = new Map();

  function fmtPct(v) {
    return v === null || v === undefined || Number.isNaN(v) ? "N/A" : `${Number(v).toFixed(1)}%`;
  }

  function fmtPp(v) {
    if (v === null || v === undefined || Number.isNaN(v)) return "N/A";
    const num = Number(v);
    const sign = num > 0 ? "+" : "";
    return `${sign}${num.toFixed(1)} pp`;
  }

  function fmtInt(v) {
    return v === null || v === undefined || Number.isNaN(v) ? "N/A" : Math.round(Number(v)).toLocaleString("en-IE");
  }

  function svgEl(tag, attrs) {
    const el = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        el.setAttribute(k, String(v));
      }
    }
    return el;
  }

  function binColor(val, bins, colors) {
    if (val === null || val === undefined || Number.isNaN(val)) return "#cbd5e1";
    for (let i = 0; i < bins.length - 1; i++) {
      if (val <= bins[i + 1]) {
        return colors[Math.min(i, colors.length - 1)];
      }
    }
    return colors[colors.length - 1];
  }

  function getEdMetricValue(props, period, mode) {
    const m = MODE_META[mode];
    if (period === "chg_11_22") return props[`d_${m.chgMid}_11_22`];
    if (period === "chg_16_22") return props[`d_${m.chgMid}_16_22`];
    const yrSuffix = period.replace("y20", "");
    return props[`${m.levelPrefix}${yrSuffix}`];
  }

  function getEdSuppressed(props, period) {
    if (period === "y2011") return props.s11 === 1;
    if (period === "y2016") return props.s16 === 1;
    if (period === "y2022") return props.s22 === 1;
    if (period === "chg_16_22") return props.s16 === 1 || props.s22 === 1;
    return props.s11 === 1 || props.s22 === 1;
  }

  function getClusterInfo(props) {
    const p = state.period;
    const m = state.mode;
    if (state.layer === "lisa") {
      if (p === "chg_11_22" && m === "active") return { val: props.ls_ac_11_22, label: "LISA 2011–22 Active Change (FDR)" };
      if (p === "chg_11_22" && m === "pt") return { val: props.ls_pt_11_22, label: "LISA 2011–22 PT Change (FDR)" };
      if (p === "chg_11_22" && m === "cycle") return { val: props.ls_cy_11_22, label: "LISA 2011–22 Cycle Change (FDR)" };
      if (p === "chg_16_22") return { val: props.ls_su_16_22, label: "LISA 2016–22 Sustainable Change (FDR)" };
      if (p === "y2011") return { val: props.ls_su_11, label: "LISA 2011 Sustainable Level (FDR)" };
      if (p === "y2016") return { val: props.ls_su_16, label: "LISA 2016 Sustainable Level (FDR)" };
      if (p === "y2022" && m === "active") return { val: props.ls_ac_22, label: "LISA 2022 Active Level (FDR)" };
      if (p === "y2022" && m === "pt") return { val: props.ls_pt_22, label: "LISA 2022 PT Level (FDR)" };
      if (p === "y2022" && m === "cycle") return { val: props.ls_cy_22, label: "LISA 2022 Cycle Level (FDR)" };
      if (p === "y2022") return { val: props.ls_su_22, label: "LISA 2022 Sustainable Level (FDR)" };
      return { val: props.ls_su_11_22, label: "LISA 2011–22 Sustainable Change (FDR)" };
    }
    if (state.layer === "gi") {
      if (p === "chg_16_22") return { val: props.gi_su_16_22, label: "Gi* 2016–22 Sustainable Change (FDR)" };
      if (p === "y2022" || p === "y2016" || p === "y2011") return { val: props.gi_su_22, label: "Gi* 2022 Sustainable Level (FDR)" };
      return { val: props.gi_su_11_22, label: "Gi* 2011–22 Sustainable Change (FDR)" };
    }
    return { val: String(props.sk), label: "SKATER Regional Trajectory (k=4)" };
  }

  function styleEdFeature(feature) {
    const props = feature.properties;
    const isSelected = props.id === state.selectedEdId;
    const suppressed = getEdSuppressed(props, state.period);

    let fillColor = "#ebeef2";
    if (suppressed) {
      fillColor = "url(#suppressed-hatch)";
    } else if (state.layer === "choropleth") {
      const val = getEdMetricValue(props, state.period, state.mode);
      const isChange = state.period.startsWith("chg_");
      const spec = state.meta.palettes_and_breaks[isChange ? "change" : "level"][state.mode];
      fillColor = binColor(val, spec.bins, spec.colors);
    } else {
      const cl = getClusterInfo(props);
      const pal = state.meta.palettes_and_breaks[state.layer];
      fillColor = (pal[cl.val] && pal[cl.val].color) || "#ebebeb";
    }

    return {
      fillColor,
      fillOpacity: isSelected ? 0.96 : 0.87,
      color: isSelected ? INK_PRIMARY : "#4c5157",
      weight: isSelected ? 2.5 : 0.55,
      opacity: 1,
    };
  }

  function ensureHatchPattern() {
    const svgPane = map.getPanes().overlayPane.querySelector("svg");
    if (!svgPane || svgPane.querySelector("#suppressed-hatch")) return;
    const defs = svgEl("defs");
    const pat = svgEl("pattern", {
      id: "suppressed-hatch",
      width: 8,
      height: 8,
      patternUnits: "userSpaceOnUse",
      patternTransform: "rotate(45)",
    });
    pat.appendChild(svgEl("rect", { width: 8, height: 8, fill: "#fcfbf7" }));
    pat.appendChild(svgEl("line", { x1: 0, y1: 0, x2: 0, y2: 8, stroke: "#94a3b8", "stroke-width": 2 }));
    defs.appendChild(pat);
    svgPane.insertBefore(defs, svgPane.firstChild);
  }

  function renderHeadlines() {
    const grid = document.getElementById("kpi-grid");
    grid.innerHTML = state.meta.headline_kpis
      .map((k) => {
        const isNeg = k.delta_text.trim().startsWith("-");
        return `
      <article class="kpi-cell">
        <div class="kpi-area">${k.area}</div>
        <div class="kpi-label">${k.label}</div>
        <div class="kpi-value">${k.value_text}</div>
        <div class="kpi-delta ${isNeg ? "is-neg" : ""}">${k.delta_text}</div>
        <div class="kpi-sub">${k.subtext}</div>
      </article>`;
      })
      .join("");
  }

  function renderMapLegend() {
    const box = document.getElementById("map-legend");
    const items = [];
    let title = "";

    if (state.layer === "choropleth") {
      const isChange = state.period.startsWith("chg_");
      const spec = state.meta.palettes_and_breaks[isChange ? "change" : "level"][state.mode];
      const periodName =
        state.period === "chg_11_22"
          ? "2011–2022 Change"
          : state.period === "chg_16_22"
          ? "2016–2022 Change"
          : `${state.period.replace("y", "")} Share`;
      title = `${MODE_META[state.mode].label} · ${periodName}`;
      const bins = spec.bins;
      for (let i = 0; i < bins.length - 1; i++) {
        const lo = bins[i];
        const hi = bins[i + 1];
        const color = spec.colors[Math.min(i, spec.colors.length - 1)];
        let lbl = "";
        if (i === 0) {
          lbl = isChange ? `< ${hi > 0 ? "+" : ""}${hi} pp` : `< ${hi}%`;
        } else if (i === bins.length - 2) {
          lbl = isChange ? `≥ ${lo > 0 ? "+" : ""}${lo} pp` : `≥ ${lo}%`;
        } else {
          lbl = isChange ? `${lo > 0 ? "+" : ""}${lo} to ${hi > 0 ? "+" : ""}${hi} pp` : `${lo}–${hi}%`;
        }
        items.push(`<div class="legend-item"><span class="legend-swatch" style="background:${color}"></span><span>${lbl}</span></div>`);
      }
    } else {
      const clSample = getClusterInfo(state.eds.features[0].properties);
      title = clSample.label;
      const pal = state.meta.palettes_and_breaks[state.layer];
      for (const obj of Object.values(pal)) {
        items.push(`<div class="legend-item"><span class="legend-swatch" style="background:${obj.color}"></span><span>${obj.label}</span></div>`);
      }
    }

    items.push(
      `<div class="legend-item" style="margin-top:4px; border-top:1px solid #d5cebf; padding-top:4px;"><span class="legend-swatch hatched"></span><span>Too few travellers (&lt;50; ${state.meta.n_eds_suppressed} EDs, ${state.meta.n_small_areas_suppressed} SAs)</span></div>`
    );

    box.innerHTML = `<div class="legend-title">${title}</div>${items.join("")}`;
  }

  function updateMapStyles() {
    if (!edLayer) return;
    edLayer.setStyle(styleEdFeature);
    ensureHatchPattern();
    renderMapLegend();
  }

  function renderEdInspector(props) {
    state.selectedEdId = props.id;
    document.getElementById("inspector-title").textContent = `${props.name} (ED)`;
    const sbTxt = props.sb === 1 ? "Boundary stable (IoU ≥ 0.90)" : "Adjusted boundary ED";
    document.getElementById("inspector-meta").innerHTML = `${props.la} · <span class="badge">${props.skl}</span> · ${sbTxt}`;

    const curVal = getEdMetricValue(props, state.period, state.mode);
    const curFmt = state.period.startsWith("chg_") ? fmtPp(curVal) : fmtPct(curVal);
    document.getElementById("inspector-stats").innerHTML = `
      <div class="ledger-cell"><dt class="ledger-label">Selected View</dt><dd class="ledger-val" style="margin:0;">${curFmt}</dd></div>
      <div class="ledger-cell"><dt class="ledger-label">2022 Travellers (Excl. WFH)</dt><dd class="ledger-val" style="margin:0;">N = ${fmtInt(props.d22)}</dd></div>
      <div class="ledger-cell"><dt class="ledger-label">2011 → 2022 Sustainable</dt><dd class="ledger-val" style="margin:0;">${fmtPct(props.su11)} → ${fmtPct(props.su22)} (${fmtPp(props.d_su_11_22)})</dd></div>
      <div class="ledger-cell"><dt class="ledger-label">2022 WFH Share (Incl. WFH Sust.)</dt><dd class="ledger-val" style="margin:0;">${fmtPct(props.wfh22)} (${fmtPct(props.suw22)})</dd></div>
    `;

    // 3-point Census trajectory SVG
    const svg = document.getElementById("ed-sparkline");
    svg.innerHTML = "";
    const W = 360;
    const H = 155;
    const pad = { l: 38, r: 22, t: 18, b: 28 };
    const iw = W - pad.l - pad.r;
    const ih = H - pad.t - pad.b;
    const xs = [pad.l, pad.l + iw * 0.45, pad.l + iw];
    const yScale = (pct) => pad.t + ih * (1 - Math.max(0, Math.min(100, pct)) / 100);

    for (const tick of [0, 25, 50, 75, 100]) {
      const y = yScale(tick);
      svg.appendChild(svgEl("line", { x1: pad.l, y1: y, x2: W - pad.r, y2: y, stroke: GRID_HAIRLINE, "stroke-width": 1 }));
      const txt = svgEl("text", { x: pad.l - 6, y: y + 4, "text-anchor": "end", "font-size": 10, "font-family": FONT_MONO, fill: AXIS_INK });
      txt.textContent = `${tick}%`;
      svg.appendChild(txt);
    }

    const yrs = ["2011", "2016", "2022"];
    yrs.forEach((yr, i) => {
      const t = svgEl("text", { x: xs[i], y: H - 8, "text-anchor": "middle", "font-size": 11, "font-family": FONT_MONO, "font-weight": 500, fill: INK_PRIMARY });
      t.textContent = yr;
      svg.appendChild(t);
    });

    const seriesDefs = [
      { label: "Sustainable", color: "#0072B2", vals: [props.su11, props.su16, props.su22], dash: "" },
      { label: "Active", color: "#009E73", vals: [props.ac11, props.ac16, props.ac22], dash: "4,3" },
      { label: "PT", color: "#CC79A7", vals: [props.pt11, props.pt16, props.pt22], dash: "2,2" },
      { label: "Car Driver", color: "#D55E00", vals: [props.cd11, props.cd16, props.cd22], dash: "" },
    ];

    seriesDefs.forEach((s, idx) => {
      const pts = s.vals.map((v, i) => `${xs[i]},${yScale(v)}`).join(" ");
      svg.appendChild(
        svgEl("polyline", {
          fill: "none",
          stroke: s.color,
          "stroke-width": s.label === "Sustainable" ? 2.6 : 1.9,
          "stroke-dasharray": s.dash,
          points: pts,
        })
      );
      s.vals.forEach((v, i) => {
        svg.appendChild(svgEl("circle", { cx: xs[i], cy: yScale(v), r: 3.4, fill: s.color, stroke: "#fcfbf7", "stroke-width": 1.2 }));
      });
      const lx = pad.l + idx * 76;
      svg.appendChild(svgEl("line", { x1: lx, y1: 8, x2: lx + 12, y2: 8, stroke: s.color, "stroke-width": 2.4 }));
      const ltxt = svgEl("text", { x: lx + 15, y: 11, "font-size": 9.5, "font-family": FONT_SANS, fill: INK_PRIMARY });
      ltxt.textContent = s.label;
      svg.appendChild(ltxt);
    });

    document.getElementById("inspector-breakdown").innerHTML = `
      <div><strong>Mode Split (2011 → 2022):</strong> Walk ${fmtPct(props.w11)} → ${fmtPct(props.w22)} · Cycle ${fmtPct(props.c11)} → ${fmtPct(props.c22)} · Bus ${fmtPct(props.b11)} → ${fmtPct(props.b22)} · Rail/Luas ${fmtPct(props.r11)} → ${fmtPct(props.r22)}</div>
      <div class="muted" style="margin-top:3px;">2022 LISA Cluster: <span class="mono">${props.ls_su_22}</span> · 2011–22 Change LISA: <span class="mono">${props.ls_su_11_22}</span> · Denom N=${fmtInt(props.d11)} (2011), N=${fmtInt(props.d16)} (2016)</div>
    `;

    updateMapStyles();
    highlightTableRow(props.id);
  }

  function renderCounterSparkline(siteId) {
    state.selectedCounterId = siteId;
    const sel = document.getElementById("counter-select");
    if (sel.value !== siteId) sel.value = siteId;
    const feat = state.counters.features.find((f) => f.properties.site_id === siteId) || state.counters.features[0];
    const p = feat.properties;
    document.getElementById("counter-name-label").textContent = p.display_name;

    const svg = document.getElementById("counter-sparkline");
    svg.innerHTML = "";
    const W = 360;
    const H = 115;
    const pad = { l: 38, r: 16, t: 14, b: 22 };
    const iw = W - pad.l - pad.r;
    const ih = H - pad.t - pad.b;

    const validPts = p.series.filter((d) => d.index_base !== null);
    const maxY = Math.max(125, ...validPts.map((d) => d.index_base + 10));
    const yScale = (v) => pad.t + ih * (1 - Math.max(0, Math.min(maxY, v)) / maxY);
    const xScale = (i) => pad.l + (i / (p.series.length - 1)) * iw;

    const y100 = yScale(100);
    svg.appendChild(svgEl("line", { x1: pad.l, y1: y100, x2: W - pad.r, y2: y100, stroke: "#9e9684", "stroke-dasharray": "4,3", "stroke-width": 1 }));
    const t100 = svgEl("text", { x: pad.l - 4, y: y100 + 3, "text-anchor": "end", "font-size": 9.5, "font-family": FONT_MONO, fill: AXIS_INK });
    t100.textContent = "100";
    svg.appendChild(t100);

    let segment = [];
    const flushSegment = () => {
      if (segment.length >= 2) {
        svg.appendChild(
          svgEl("polyline", {
            fill: "none",
            stroke: ACCENT_GREEN,
            "stroke-width": 2.4,
            points: segment.map((pt) => `${pt.x},${pt.y}`).join(" "),
          })
        );
      }
      segment = [];
    };

    p.series.forEach((d, idx) => {
      const x = xScale(idx);
      const yrTxt = svgEl("text", { x, y: H - 5, "text-anchor": "middle", "font-size": 9.5, "font-family": FONT_MONO, fill: AXIS_INK });
      yrTxt.textContent = `'${String(d.year).slice(2)}`;
      svg.appendChild(yrTxt);

      if (d.index_base !== null) {
        const y = yScale(d.index_base);
        segment.push({ x, y });
        svg.appendChild(svgEl("circle", { cx: x, cy: y, r: 3.3, fill: ACCENT_GREEN, stroke: "#fcfbf7", "stroke-width": 1.2 }));
      } else {
        flushSegment();
        const gy = pad.t + ih * 0.52;
        svg.appendChild(svgEl("line", { x1: x - 3, y1: gy - 3, x2: x + 3, y2: gy + 3, stroke: "#92400e", "stroke-width": 1.6 }));
        svg.appendChild(svgEl("line", { x1: x + 3, y1: gy - 3, x2: x - 3, y2: gy + 3, stroke: "#92400e", "stroke-width": 1.6 }));
      }
    });
    flushSegment();

    const invalidYrs = p.series.filter((d) => d.index_base === null).map((d) => d.year);
    const gapMsg = invalidYrs.length > 0 ? `Blank gaps (<80% valid days or not installed): ${invalidYrs.join(", ")}.` : "≥80% valid days across all years 2019–2025.";
    const lastValid = validPts[validPts.length - 1];
    document.getElementById("counter-note").textContent =
      `Baseline ${p.base_year}=100 · Setup ${p.setup_date} · Latest valid (${lastValid.year}): ${fmtInt(lastValid.mean_daily_count)}/day (index ${lastValid.index_base.toFixed(1)}). ${gapMsg}`;
  }

  function initMap() {
    const bounds = L.latLngBounds([53.17, -6.58], [53.64, -6.01]);
    map = L.map("dublin-map", {
      center: [53.36, -6.26],
      zoom: 11,
      minZoom: 10,
      maxZoom: 15,
      maxBounds: bounds.pad(0.25),
      attributionControl: false,
    });

    edLayer = L.geoJSON(state.eds, {
      style: styleEdFeature,
      onEachFeature: (feature, layer) => {
        edFeatureLayers.set(feature.properties.id, layer);
        layer.on({
          click: () => renderEdInspector(feature.properties),
          mouseover: () => {
            if (feature.properties.id !== state.selectedEdId) {
              layer.setStyle({ weight: 1.8, color: INK_PRIMARY });
            }
          },
          mouseout: () => {
            if (feature.properties.id !== state.selectedEdId) {
              edLayer.resetStyle(layer);
            }
          },
        });
        layer.bindTooltip(
          () => {
            const p = feature.properties;
            const v = getEdMetricValue(p, state.period, state.mode);
            const f = state.period.startsWith("chg_") ? fmtPp(v) : fmtPct(v);
            return `<strong>${p.name}</strong> (${p.la})<br/>${MODE_META[state.mode].label}: <strong>${f}</strong><br/>2022 Travellers: ${fmtInt(p.d22)}`;
          },
          { sticky: true, direction: "top" }
        );
      },
    }).addTo(map);

    laLayer = L.geoJSON(state.la, {
      interactive: false,
      style: { fill: false, color: INK_PRIMARY, weight: 1.7, opacity: 0.78, dashArray: "5,3" },
    }).addTo(map);

    counterLayer = L.geoJSON(state.counters, {
      pointToLayer: (feature, latlng) =>
        L.circleMarker(latlng, {
          radius: 7,
          fillColor: "#E69F00",
          color: INK_PRIMARY,
          weight: 2,
          fillOpacity: 0.96,
        }),
      onEachFeature: (feature, layer) => {
        layer.bindTooltip(`<strong>Counter: ${feature.properties.display_name}</strong><br/>Click to inspect 2019–2025 index`);
        layer.on("click", (e) => {
          L.DomEvent.stopPropagation(e);
          renderCounterSparkline(feature.properties.site_id);
        });
      },
    }).addTo(map);

    labelLayer = L.layerGroup();
    state.meta.reference_places.forEach((pl) => {
      const isCordon = pl.kind === "cordon_centre";
      const m = L.marker([pl.lat, pl.lon], {
        interactive: false,
        icon: L.divIcon({
          className: `place-label ${isCordon ? "cordon-label" : ""}`,
          html: pl.name,
          iconSize: null,
        }),
      });
      labelLayer.addLayer(m);
    });
    labelLayer.addTo(map);

    map.fitBounds(edLayer.getBounds(), { padding: [16, 16] });
    ensureHatchPattern();
    renderMapLegend();

    const defaultEd =
      state.eds.features.find((f) => f.properties.name.toLowerCase().includes("rathmines east")) ||
      state.eds.features[0];
    renderEdInspector(defaultEd.properties);
  }

  function populateSelectorsAndTable() {
    const edSel = document.getElementById("ed-jump-select");
    const sortedEds = [...state.eds.features].sort((a, b) => a.properties.name.localeCompare(b.properties.name));
    sortedEds.forEach((f) => {
      const opt = document.createElement("option");
      opt.value = f.properties.id;
      opt.textContent = `${f.properties.name} (${f.properties.la})`;
      edSel.appendChild(opt);
    });
    edSel.addEventListener("change", () => {
      const f = state.eds.features.find((x) => x.properties.id === edSel.value);
      if (f) {
        renderEdInspector(f.properties);
        const lyr = edFeatureLayers.get(f.properties.id);
        if (lyr) map.fitBounds(lyr.getBounds(), { maxZoom: 13, padding: [40, 40] });
      }
    });

    const cntSel = document.getElementById("counter-select");
    state.counters.features.forEach((f) => {
      const opt = document.createElement("option");
      opt.value = f.properties.site_id;
      opt.textContent = f.properties.display_name;
      cntSel.appendChild(opt);
    });
    cntSel.addEventListener("change", () => renderCounterSparkline(cntSel.value));
    renderCounterSparkline("grove_road_totem");

    renderEdTable();
  }

  function renderEdTable() {
    const query = document.getElementById("table-search").value.trim().toLowerCase();
    const laFilter = document.getElementById("table-la-filter").value;
    const rows = state.eds.features
      .map((f) => f.properties)
      .filter((p) => {
        if (laFilter !== "ALL") {
          const normLa = p.la.replace("/", "-");
          if (normLa !== laFilter) return false;
        }
        if (query) {
          return p.name.toLowerCase().includes(query) || p.la.toLowerCase().includes(query);
        }
        return true;
      })
      .sort((a, b) => {
        const av = a[state.sortCol];
        const bv = b[state.sortCol];
        const cmp = typeof av === "string" ? av.localeCompare(bv) : (av || 0) - (bv || 0);
        return state.sortAsc ? cmp : -cmp;
      });

    const tbody = document.querySelector("#ed-data-table tbody");
    tbody.innerHTML = rows
      .map(
        (p) => `
      <tr class="clickable-row ${p.id === state.selectedEdId ? "selected-row" : ""}" data-ed-id="${p.id}" tabindex="0">
        <td>${p.name}</td>
        <td>${p.la}</td>
        <td class="mono">${fmtPct(p.su11)}</td>
        <td class="mono">${fmtPct(p.su16)}</td>
        <td class="mono">${fmtPct(p.su22)}</td>
        <td class="mono">${fmtPp(p.d_su_11_22)}</td>
        <td class="mono">${fmtInt(p.d22)}</td>
        <td class="mono">R${p.sk}</td>
      </tr>`
      )
      .join("");

    tbody.querySelectorAll("tr").forEach((tr) => {
      const activate = () => {
        const id = tr.getAttribute("data-ed-id");
        const feat = state.eds.features.find((x) => x.properties.id === id);
        if (feat) {
          renderEdInspector(feat.properties);
          const lyr = edFeatureLayers.get(id);
          if (lyr) map.fitBounds(lyr.getBounds(), { maxZoom: 13, padding: [35, 35] });
        }
      };
      tr.addEventListener("click", activate);
      tr.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          activate();
        }
      });
    });
  }

  function highlightTableRow(edId) {
    document.querySelectorAll("#ed-data-table tbody tr").forEach((tr) => {
      tr.classList.toggle("selected-row", tr.getAttribute("data-ed-id") === edId);
    });
  }

  function renderCordonChart() {
    const data = state.meta.canal_cordon;
    const svg = document.getElementById("cordon-chart");
    svg.innerHTML = "";
    const W = 760;
    const H = 360;
    const pad = { l: 48, r: 24, t: 34, b: 38 };
    const iw = W - pad.l - pad.r;
    const ih = H - pad.t - pad.b;

    const xScale = (yr) => pad.l + ((yr - 2006) / (2025 - 2006)) * iw;
    const yScale = (pct) => pad.t + ih * (1 - Math.max(0, Math.min(85, pct)) / 85);

    // COVID 2020-2021 highlight band
    const x2020 = xScale(2020);
    const bandW = xScale(2021) - xScale(2019);
    svg.appendChild(svgEl("rect", { x: xScale(2019.6), y: pad.t, width: bandW * 0.72, height: ih, fill: "#fbf3e4", stroke: "#dec49a", "stroke-width": 0.75 }));
    const covLbl = svgEl("text", { x: x2020, y: pad.t + 15, "text-anchor": "middle", "font-size": 10.5, "font-family": FONT_SANS, "font-weight": 600, fill: "#92400e" });
    covLbl.textContent = "2020 PT: No Data";
    svg.appendChild(covLbl);

    // Gridlines
    for (const tick of [0, 20, 40, 60, 80]) {
      const y = yScale(tick);
      svg.appendChild(svgEl("line", { x1: pad.l, y1: y, x2: W - pad.r, y2: y, stroke: GRID_HAIRLINE, "stroke-width": 1 }));
      const t = svgEl("text", { x: pad.l - 8, y: y + 4, "text-anchor": "end", "font-size": 10.5, "font-family": FONT_MONO, fill: AXIS_INK });
      t.textContent = `${tick}%`;
      svg.appendChild(t);
    }

    for (const yr of [2006, 2009, 2012, 2015, 2019, 2022, 2025]) {
      const x = xScale(yr);
      const t = svgEl("text", { x, y: H - 12, "text-anchor": "middle", "font-size": 11, "font-family": FONT_MONO, "font-weight": 500, fill: INK_PRIMARY });
      t.textContent = String(yr);
      svg.appendChild(t);
    }

    const drawGapLine = (field, color, width, dash) => {
      let seg = [];
      const flush = () => {
        if (seg.length >= 2) {
          svg.appendChild(svgEl("polyline", { fill: "none", stroke: color, "stroke-width": width, "stroke-dasharray": dash, points: seg.join(" ") }));
        }
        seg = [];
      };
      data.forEach((d) => {
        if (d[field] === null || d[field] === undefined) {
          flush();
        } else {
          seg.push(`${xScale(d.year)},${yScale(d[field])}`);
        }
      });
      flush();
    };

    if (state.showInclTaxi) {
      drawGapLine("sustainable_incl_taxi_nta_pct", "#009E73", 2.2, "6,4");
    }
    drawGapLine("sustainable_excl_taxi_pct", "#0072B2", 3.2, "");
    drawGapLine("pt_pct", "#CC79A7", 2.1, "");
    drawGapLine("car_pct", "#D55E00", 2.3, "");
    drawGapLine("active_pct", "#E69F00", 2.0, "3,2");

    // Vertical slider cursor line
    const cx = xScale(state.sliderYear);
    svg.appendChild(svgEl("line", { x1: cx, y1: pad.t, x2: cx, y2: pad.t + ih, stroke: ACCENT_GREEN, "stroke-width": 2, "stroke-dasharray": "4,3" }));
    const activeDatum = data.find((d) => d.year === state.sliderYear);
    if (activeDatum) {
      const pointsToHighlight = [
        { f: "sustainable_excl_taxi_pct", c: "#0072B2" },
        { f: "pt_pct", c: "#CC79A7" },
        { f: "car_pct", c: "#D55E00" },
        { f: "active_pct", c: "#E69F00" },
      ];
      if (state.showInclTaxi) pointsToHighlight.push({ f: "sustainable_incl_taxi_nta_pct", c: "#009E73" });
      pointsToHighlight.forEach((pt) => {
        if (activeDatum[pt.f] !== null) {
          svg.appendChild(svgEl("circle", { cx, cy: yScale(activeDatum[pt.f]), r: 4.5, fill: pt.c, stroke: "#fcfbf7", "stroke-width": 1.5 }));
        }
      });
    }

    const legendItems = [
      { l: "Sustainable (excl. taxi)", c: "#0072B2" },
      ...(state.showInclTaxi ? [{ l: "NTA (incl. taxi)", c: "#009E73" }] : []),
      { l: "Public Transport", c: "#CC79A7" },
      { l: "Private Car", c: "#D55E00" },
      { l: "Active (Walk+Cycle)", c: "#E69F00" },
    ];
    let lx = pad.l;
    legendItems.forEach((it) => {
      svg.appendChild(svgEl("line", { x1: lx, y1: 12, x2: lx + 12, y2: 12, stroke: it.c, "stroke-width": 3 }));
      const t = svgEl("text", { x: lx + 16, y: 16, "font-size": 10, "font-family": FONT_SANS, fill: INK_PRIMARY, "font-weight": 600 });
      t.textContent = it.l;
      svg.appendChild(t);
      lx += it.l.length * 5.7 + 26;
    });

    renderSliderReadout();
  }

  function renderSliderReadout() {
    const yr = state.sliderYear;
    document.getElementById("slider-year-display").textContent = yr === 2020 ? "2020*" : String(yr);
    document.getElementById("cordon-year-slider").value = String(yr);
    document.querySelectorAll(".milestone-btn").forEach((b) => {
      b.setAttribute("aria-pressed", String(Number(b.getAttribute("data-year")) === yr));
    });

    const d = state.meta.canal_cordon.find((x) => x.year === yr);
    const pso = state.meta.pso_annual.find((x) => x.year === yr);
    const db = state.meta.dublinbikes.find((x) => x.year === yr);
    const box = document.getElementById("slider-readout");

    if (!d) return;

    if (d.pt_missing_flag) {
      box.innerHTML = `
        <h3 style="margin:0 0 0.45rem; font-family:var(--font-serif); font-size:1.25rem;">${yr} — Partial Cordon Observation</h3>
        <p style="margin:0 0 0.65rem; color:#92400e;"><strong>2020 Public Transport: No Data.</strong> COVID-19 survey omitted bus, rail &amp; Luas counts, so sustainable mode share cannot be computed.</p>
        <dl class="ledger-rows">
          <div class="ledger-cell"><dt class="ledger-label">Cars Recorded</dt><dd class="ledger-val" style="margin:0;">${fmtInt(d.car)}</dd></div>
          <div class="ledger-cell"><dt class="ledger-label">Walk + Cycle</dt><dd class="ledger-val" style="margin:0;">${fmtInt(d.walk)} + ${fmtInt(d.cycle)}</dd></div>
        </dl>
        ${pso ? `<p class="small-text" style="margin:0.75rem 0 0;"><strong>Regional NTA PSO (${yr}):</strong> <span class="mono">${pso.dublin_total_pso_m.toFixed(1)}M</span> all-day journeys (lockdown drop from 243.2M in 2019).</p>` : ""}
        ${db ? `<p class="small-text" style="margin:0.25rem 0 0;"><strong>CSO Dublinbikes (${yr}):</strong> <span class="mono">${fmtInt(db.journeys)}</span> trips.</p>` : ""}
      `;
      return;
    }

    const modeBars = [
      { label: "Bus", val: d.bus_pct, n: d.bus, color: "#0072B2" },
      { label: "Rail / DART", val: d.rail_pct, n: d.rail, color: "#56B4E9" },
      { label: "Luas", val: d.luas_pct, n: d.luas, color: "#CC79A7" },
      { label: "Walking", val: d.walk_pct, n: d.walk, color: "#009E73" },
      { label: "Cycling", val: d.cycle_pct, n: d.cycle, color: "#E69F00" },
      { label: "Private Car", val: d.car_pct, n: d.car, color: "#D55E00" },
      { label: "Taxi", val: d.taxi_pct, n: d.taxi, color: "#64748b" },
    ];

    box.innerHTML = `
      <h3 style="margin:0 0 0.5rem; font-family:var(--font-serif); font-size:1.25rem;">${yr} Annual Snapshot</h3>
      <dl class="ledger-rows" style="margin-bottom:0.75rem;">
        <div class="ledger-cell"><dt class="ledger-label">Sustainable (Excl. Taxi)</dt><dd class="ledger-val" style="margin:0; color:var(--accent-ink);">${fmtPct(d.sustainable_excl_taxi_pct)}</dd></div>
        <div class="ledger-cell"><dt class="ledger-label">NTA Basis (Incl. Taxi)</dt><dd class="ledger-val" style="margin:0;">${fmtPct(d.sustainable_incl_taxi_nta_pct)}</dd></div>
        <div class="ledger-cell"><dt class="ledger-label">Total Inbound Persons</dt><dd class="ledger-val" style="margin:0;">${fmtInt(d.total_persons)}</dd></div>
        <div class="ledger-cell"><dt class="ledger-label">All PT Crossings</dt><dd class="ledger-val" style="margin:0;">${fmtInt(d.all_pt)} (${fmtPct(d.pt_pct)})</dd></div>
      </dl>
      ${modeBars
        .map(
          (m) => `
        <div class="bar-row">
          <div class="bar-row-head"><span>${m.label}</span><span class="mono"><strong>${fmtPct(m.val)}</strong> (${fmtInt(m.n)})</span></div>
          <div class="bar-track"><div class="bar-fill" style="width:${Math.min(100, m.val * 2)}%; background:${m.color};"></div></div>
        </div>`
        )
        .join("")}
      <div style="border-top:1px solid var(--rule); padding-top:0.5rem; margin-top:0.6rem;" class="small-text">
        ${pso ? `<div><strong>Regional NTA PSO (${yr}):</strong> <span class="mono">${pso.dublin_total_pso_m.toFixed(1)}M</span> boardings (${pso.per_capita.toFixed(1)}/cap)</div>` : `<div class="muted">Regional NTA PSO harmonized series starts 2013.</div>`}
        ${db ? `<div><strong>CSO Dublinbikes (${yr}):</strong> <span class="mono">${fmtInt(db.journeys)}</span> annual journeys</div>` : ""}
      </div>
    `;
  }

  function renderSupportingCharts() {
    const psoSvg = document.getElementById("pso-chart");
    psoSvg.innerHTML = "";
    const pso = state.meta.pso_annual;
    const W = 580;
    const H = 280;
    const pad = { l: 48, r: 16, t: 28, b: 34 };
    const iw = W - pad.l - pad.r;
    const ih = H - pad.t - pad.b;
    const maxPso = 310;
    const yS = (v) => pad.t + ih * (1 - v / maxPso);
    const barW = (iw / pso.length) * 0.7;
    const step = iw / pso.length;

    for (const tk of [0, 100, 200, 300]) {
      const y = yS(tk);
      psoSvg.appendChild(svgEl("line", { x1: pad.l, y1: y, x2: W - pad.r, y2: y, stroke: GRID_HAIRLINE }));
      const txt = svgEl("text", { x: pad.l - 6, y: y + 4, "text-anchor": "end", "font-size": 10.5, "font-family": FONT_MONO, fill: AXIS_INK });
      txt.textContent = `${tk}M`;
      psoSvg.appendChild(txt);
    }

    const parts = [
      { k: "dublin_city_bus_m", c: "#0072B2", l: "City Bus" },
      { k: "luas_m", c: "#CC79A7", l: "Luas" },
      { k: "dublin_commuter_dart_rail_m", c: "#009E73", l: "DART/Rail" },
      { k: "dublin_commuter_bus_m", c: "#E69F00", l: "Commuter Bus" },
    ];

    pso.forEach((d, idx) => {
      const x = pad.l + idx * step + (step - barW) / 2;
      let acc = 0;
      parts.forEach((p) => {
        const val = d[p.k];
        const yTop = yS(acc + val);
        const yBot = yS(acc);
        psoSvg.appendChild(svgEl("rect", { x, y: yTop, width: barW, height: Math.max(0, yBot - yTop), fill: p.c }));
        acc += val;
      });
      if (d.year === 2013 || d.year === 2019 || d.year === 2020 || d.year === 2025) {
        const topTxt = svgEl("text", { x: x + barW / 2, y: yS(acc) - 4, "text-anchor": "middle", "font-size": 9.2, "font-family": FONT_MONO, "font-weight": 500, fill: INK_PRIMARY });
        topTxt.textContent = `${d.dublin_total_pso_m.toFixed(1)}M`;
        psoSvg.appendChild(topTxt);
      }
      const yrTxt = svgEl("text", { x: x + barW / 2, y: H - 10, "text-anchor": "middle", "font-size": 9.5, "font-family": FONT_MONO, fill: AXIS_INK });
      yrTxt.textContent = `'${String(d.year).slice(2)}`;
      psoSvg.appendChild(yrTxt);
    });

    let px = pad.l;
    parts.forEach((p) => {
      psoSvg.appendChild(svgEl("rect", { x: px, y: 6, width: 10, height: 10, fill: p.c }));
      const t = svgEl("text", { x: px + 14, y: 15, "font-size": 10, "font-family": FONT_SANS, fill: INK_PRIMARY, "font-weight": 600 });
      t.textContent = p.l;
      psoSvg.appendChild(t);
      px += p.l.length * 6.5 + 32;
    });

    document.getElementById("pso-ops-summary").innerHTML =
      "<strong>2025 National/Dublin Operator Split:</strong> " +
      state.meta.pso_operators_2025.map((o) => `${o.operator} (<span class="mono">${o.journeys_m.toFixed(1)}M</span>)`).join(" · ");

    const cySvg = document.getElementById("cycling-compare-chart");
    cySvg.innerHTML = "";
    const yrMin = 2017;
    const yrMax = 2026;
    const xC = (yr) => pad.l + ((yr - yrMin) / (yrMax - yrMin)) * iw;
    const yC = (v) => pad.t + ih * (1 - Math.max(0, Math.min(125, v)) / 125);

    for (const tk of [0, 50, 75, 100, 125]) {
      const y = yC(tk);
      cySvg.appendChild(svgEl("line", { x1: pad.l, y1: y, x2: W - pad.r, y2: y, stroke: tk === 100 ? "#9e9684" : GRID_HAIRLINE, "stroke-dasharray": tk === 100 ? "4,3" : "" }));
      const t = svgEl("text", { x: pad.l - 6, y: y + 4, "text-anchor": "end", "font-size": 10.5, "font-family": FONT_MONO, fill: AXIS_INK });
      t.textContent = String(tk);
      cySvg.appendChild(t);
    }
    for (let yr = 2017; yr <= 2026; yr++) {
      const t = svgEl("text", { x: xC(yr), y: H - 10, "text-anchor": "middle", "font-size": 9.5, "font-family": FONT_MONO, fill: AXIS_INK });
      t.textContent = yr === 2026 ? "26*" : `'${String(yr).slice(2)}`;
      cySvg.appendChild(t);
    }

    const db2019 = state.meta.dublinbikes.find((d) => d.year === 2019).journeys;
    const dbSeries = state.meta.dublinbikes.map((d) => ({ year: d.year, val: (d.journeys / db2019) * 100 }));
    const grRaw = state.meta.cycle_panels.Grove_Road_1site_2019_2026.map((d) => ({ year: d.year, val: d.index_matched }));
    const grWx = state.meta.cycle_panels.WeatherAdj_Grove_Road_2019_2026.map((d) => ({ year: d.year, val: d.index_matched }));
    const fiveSite = state.meta.cycle_panels.Balanced_5site_chained_to_2019.map((d) => ({ year: d.year, val: d.index_matched }));

    const plotSeries = (arr, color, dash) => {
      cySvg.appendChild(
        svgEl("polyline", {
          fill: "none",
          stroke: color,
          "stroke-width": 2.4,
          "stroke-dasharray": dash,
          points: arr.map((pt) => `${xC(pt.year)},${yC(pt.val)}`).join(" "),
        })
      );
      arr.forEach((pt) => {
        cySvg.appendChild(svgEl("circle", { cx: xC(pt.year), cy: yC(pt.val), r: 3.2, fill: color, stroke: "#fcfbf7", "stroke-width": 1.2 }));
      });
    };

    plotSeries(grRaw, "#0072B2", "");
    plotSeries(grWx, "#009E73", "4,3");
    plotSeries(fiveSite, "#E69F00", "");
    plotSeries(dbSeries, "#D55E00", "");

    const cLeg = [
      { l: "Grove Rd Raw", c: "#0072B2" },
      { l: "Grove Rd Weather-Adj", c: "#009E73" },
      { l: "5-Site Panel (Chained)", c: "#E69F00" },
      { l: "CSO Dublinbikes", c: "#D55E00" },
    ];
    let clx = pad.l;
    cLeg.forEach((it) => {
      cySvg.appendChild(svgEl("line", { x1: clx, y1: 11, x2: clx + 12, y2: 11, stroke: it.c, "stroke-width": 2.8 }));
      const t = svgEl("text", { x: clx + 15, y: 15, "font-size": 9.8, "font-family": FONT_SANS, fill: INK_PRIMARY, "font-weight": 600 });
      t.textContent = it.l;
      cySvg.appendChild(t);
      clx += it.l.length * 6.0 + 26;
    });
  }

  function renderTriangulation() {
    const tbody = document.querySelector("#tri-table tbody");
    const rows = state.meta.triangulation.filter((r) => state.triFilter === "ALL" || r.mode_group === state.triFilter);
    tbody.innerHTML = rows
      .map((r) => {
        const isDiv = r.convergence_status.toLowerCase().includes("diverg");
        return `
        <tr>
          <td><strong>${r.source_name}</strong><div class="small-text muted">${r.measurement_type} (${r.unit})</div></td>
          <td><span class="badge">${r.area_code}</span><div class="small-text muted mono">${r.earliest_year}–${r.latest_year}</div></td>
          <td class="mono">${r.chg_2019_2022}</td>
          <td class="mono">${r.chg_2022_latest}</td>
          <td>
            <span class="status-pill ${isDiv ? "status-div" : "status-up"}">${r.convergence_status}</span>
            <div class="small-text" style="margin-top:4px;">${r.divergence_explanation}</div>
          </td>
        </tr>`;
      })
      .join("");
  }

  function renderAnchorsAndFooter() {
    document.querySelector("#anchors-table tbody").innerHTML = state.meta.validation_anchors
      .map(
        (a) => `
      <tr>
        <td><strong>${a.check_description}</strong><div class="small-text muted">${a.publisher}</div></td>
        <td class="mono">${typeof a.published_value === "number" && !a.published_unit.includes("%") && !a.published_unit.includes("million") ? fmtInt(a.published_value) : a.published_value} ${a.published_unit}</td>
        <td class="mono">${typeof a.extracted_value === "number" && !a.published_unit.includes("%") && !a.published_unit.includes("million") ? fmtInt(a.extracted_value) : a.extracted_value}</td>
        <td><span class="status-pill status-pass">${a.status}</span></td>
      </tr>`
      )
      .join("");

    document.getElementById("attribution-list").innerHTML =
      "<strong>Upstream Data Sources:</strong> " +
      state.meta.sources.map((s) => `${s.source_name} (${s.licence})`).join(" · ");
    document.getElementById("build-date-label").textContent = state.meta.build_date_utc;
  }

  function wireControls() {
    document.querySelectorAll("#time-buttons .pill-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.period = btn.getAttribute("data-period");
        document.querySelectorAll("#time-buttons .pill-btn").forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
        updateMapStyles();
        if (state.selectedEdId) {
          const f = state.eds.features.find((x) => x.properties.id === state.selectedEdId);
          if (f) renderEdInspector(f.properties);
        }
      });
    });

    document.getElementById("mode-select").addEventListener("change", (e) => {
      state.mode = e.target.value;
      updateMapStyles();
      if (state.selectedEdId) {
        const f = state.eds.features.find((x) => x.properties.id === state.selectedEdId);
        if (f) renderEdInspector(f.properties);
      }
    });

    document.querySelectorAll("#layer-buttons .pill-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.layer = btn.getAttribute("data-layer");
        document.querySelectorAll("#layer-buttons .pill-btn").forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
        updateMapStyles();
      });
    });

    document.getElementById("toggle-counters").addEventListener("change", (e) => {
      if (e.target.checked) counterLayer.addTo(map);
      else map.removeLayer(counterLayer);
    });
    document.getElementById("toggle-la").addEventListener("change", (e) => {
      if (e.target.checked) laLayer.addTo(map);
      else map.removeLayer(laLayer);
    });
    document.getElementById("toggle-labels").addEventListener("change", (e) => {
      if (e.target.checked) labelLayer.addTo(map);
      else map.removeLayer(labelLayer);
    });

    document.getElementById("table-search").addEventListener("input", renderEdTable);
    document.getElementById("table-la-filter").addEventListener("change", renderEdTable);
    document.querySelectorAll("#ed-data-table th button.sort-btn").forEach((b) => {
      b.addEventListener("click", () => {
        const col = b.getAttribute("data-col");
        if (state.sortCol === col) state.sortAsc = !state.sortAsc;
        else {
          state.sortCol = col;
          state.sortAsc = col === "name" || col === "la";
        }
        renderEdTable();
      });
    });

    const slider = document.getElementById("cordon-year-slider");
    slider.addEventListener("input", () => {
      state.sliderYear = Number(slider.value);
      renderCordonChart();
    });

    document.querySelectorAll(".milestone-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.sliderYear = Number(btn.getAttribute("data-year"));
        renderCordonChart();
      });
    });

    document.getElementById("taxi-toggle").addEventListener("change", (e) => {
      state.showInclTaxi = e.target.checked;
      renderCordonChart();
    });

    const playBtn = document.getElementById("slider-play-btn");
    const stopPlay = () => {
      if (state.playTimer) {
        clearInterval(state.playTimer);
        state.playTimer = null;
      }
      playBtn.setAttribute("aria-pressed", "false");
      playBtn.innerHTML = `${PLAY_SVG}<span>Play 2006–2025</span>`;
    };
    playBtn.addEventListener("click", () => {
      if (state.playTimer) {
        stopPlay();
        return;
      }
      const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const stepMs = prefersReduced ? 950 : 520;
      if (state.sliderYear >= 2025) state.sliderYear = 2006;
      renderCordonChart();
      playBtn.setAttribute("aria-pressed", "true");
      playBtn.innerHTML = `${PAUSE_SVG}<span>Pause Timeline</span>`;
      state.playTimer = setInterval(() => {
        if (state.sliderYear >= 2025) {
          stopPlay();
          return;
        }
        state.sliderYear += 1;
        renderCordonChart();
      }, stepMs);
    });

    document.querySelectorAll("#tri-filter-btns .pill-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.triFilter = btn.getAttribute("data-group");
        document.querySelectorAll("#tri-filter-btns .pill-btn").forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
        renderTriangulation();
      });
    });
  }

  async function boot() {
    try {
      const [eds, la, counters, meta] = await Promise.all([
        fetch("data/dublin_eds.geojson").then((r) => r.json()),
        fetch("data/dublin_la_outlines.geojson").then((r) => r.json()),
        fetch("data/cycle_counters.geojson").then((r) => r.json()),
        fetch("data/trends_and_meta.json").then((r) => r.json()),
      ]);
      state.eds = eds;
      state.la = la;
      state.counters = counters;
      state.meta = meta;

      renderHeadlines();
      initMap();
      populateSelectorsAndTable();
      renderCordonChart();
      renderSupportingCharts();
      renderTriangulation();
      renderAnchorsAndFooter();
      wireControls();
    } catch (err) {
      document.getElementById("main-content").insertAdjacentHTML(
        "afterbegin",
        `<div class="noscript-banner" role="alert"><strong>Error loading local data:</strong> ${err.message}. Serve <code>site/</code> via HTTP (<code>python3 -m http.server -d site 8000</code>) rather than <code>file://</code>.</div>`
      );
    }
  }

  boot();
})();
