/* ==========================================================================
   Symmetrical Components Visualiser
   Vanilla JS — Fortescue transform + interactive SVG phasor diagram
   ========================================================================== */
(() => {
  'use strict';

  /* ---------- geometry -------------------------------------------------- */

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const W = 920;
  const H = 780;
  const PAD = { left: 76, right: 28, top: 48, bottom: 60 };
  const PLOT_W = W - PAD.left - PAD.right;
  const PLOT_H = H - PAD.top - PAD.bottom;
  const SIDE = Math.min(PLOT_W, PLOT_H);
  const PLOT_X = PAD.left + (PLOT_W - SIDE) / 2;
  const PLOT_Y = PAD.top + (PLOT_H - SIDE) / 2;
  const CX = PLOT_X + SIDE / 2;
  const CY = PLOT_Y + SIDE / 2;
  const INNER = SIDE / 2 - 8;

  const FONT = "Inter, 'Segoe UI', system-ui, -apple-system, sans-serif";
  const MONO = "'JetBrains Mono', 'SFMono-Regular', Menlo, Consolas, monospace";

  /* ---------- plot palettes --------------------------------------------- */

  const PLOT_THEMES = {
    dark: {
      bgTop: '#101a33',
      bgBottom: '#080d19',
      glow: '#5b8cff',
      glowOpacity: '0.10',
      plotFill: 'rgba(255,255,255,0.012)',
      input: '#e9eefb',
      pos: '#5b8cff',
      neg: '#38d39f',
      zero: '#ff6b6b',
      grid: 'rgba(233,238,251,0.055)',
      axis: 'rgba(233,238,251,0.28)',
      tick: 'rgba(233,238,251,0.46)',
      caption: 'rgba(233,238,251,0.34)',
      border: 'rgba(233,238,251,0.07)',
      halo: '#0a1122',
      origin: '#cdd6ea',
    },
    light: {
      bgTop: '#ffffff',
      bgBottom: '#eef3fb',
      glow: '#5b8cff',
      glowOpacity: '0.07',
      plotFill: 'rgba(15,23,42,0.012)',
      input: '#1f2a44',
      pos: '#2563eb',
      neg: '#0f9d72',
      zero: '#dc2626',
      grid: 'rgba(15,23,42,0.07)',
      axis: 'rgba(15,23,42,0.24)',
      tick: 'rgba(15,23,42,0.52)',
      caption: 'rgba(15,23,42,0.40)',
      border: 'rgba(15,23,42,0.09)',
      halo: '#f6f9ff',
      origin: '#1f2a44',
    },
  };

  /* ---------- complex helpers ------------------------------------------- */

  const A_OP = { re: -0.5, im: Math.sqrt(3) / 2 };
  const A2_OP = { re: -0.5, im: -Math.sqrt(3) / 2 };
  const ORIGIN = { re: 0, im: 0 };

  const cAdd = (p, q) => ({ re: p.re + q.re, im: p.im + q.im });
  const cMul = (p, q) => ({ re: p.re * q.re - p.im * q.im, im: p.re * q.im + p.im * q.re });
  const cScale = (p, k) => ({ re: p.re * k, im: p.im * k });
  const fromPolar = (mag, deg) => {
    const r = (deg * Math.PI) / 180;
    return { re: mag * Math.cos(r), im: mag * Math.sin(r) };
  };
  const toPolar = (z) => ({
    mag: Math.hypot(z.re, z.im),
    ang: (Math.atan2(z.im, z.re) * 180) / Math.PI,
  });

  /* ---------- constants ------------------------------------------------- */

  const PHASES = [
    { key: 'a', label: 'Va', magSel: '#magA', angSel: '#angA' },
    { key: 'b', label: 'Vb', magSel: '#magB', angSel: '#angB' },
    { key: 'c', label: 'Vc', magSel: '#magC', angSel: '#angC' },
  ];

  const DEFAULTS = { a: [5, 15], b: [8, -130], c: [3, 105] };
  const PRESETS = {
    balanced: { a: [230, 0], b: [230, -120], c: [230, 120] },
    negative: { a: [230, 0], b: [230, 120], c: [230, -120] },
    single: { a: [100, 0], b: [0, 0], c: [0, 0] },
    example: DEFAULTS,
  };

  const THEME_KEY = 'scv-theme';

  const state = {
    zoom: 1,
    pan: { x: 0, y: 0 },
    scale: 1,
    baseRadius: 10,
    visible: { input: true, pos: true, neg: true, zero: true },
    data: null,
    arrows: null,
  };

  /* ---------- DOM ------------------------------------------------------- */

  const svg = document.getElementById('diagram');
  const errEl = document.getElementById('inputError');
  const metaEl = document.getElementById('plotMeta');
  const readoutEl = document.getElementById('readout');
  const presetEl = document.getElementById('preset');

  /* ---------- small utilities ------------------------------------------- */

  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  function fixed(v, d) {
    const x = Math.abs(v) < 5e-10 ? 0 : v;
    return x.toFixed(d);
  }

  function formatRect(z) {
    const re = fixed(z.re, 3);
    const im = Math.abs(z.im) < 5e-10 ? 0 : z.im;
    return `${re} ${im < 0 ? '\u2212' : '+'} j${fixed(Math.abs(im), 3)}`;
  }

  function niceCeil(v) {
    if (!(v > 0)) return 1;
    const exp = Math.floor(Math.log10(v));
    const p = Math.pow(10, exp);
    const f = v / p;
    const n = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
    return n * p;
  }

  function niceStep(v) {
    const exp = Math.floor(Math.log10(v));
    const p = Math.pow(10, exp);
    const f = v / p;
    const n = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
    return n * p;
  }

  function tickDecimals(step) {
    for (let d = 0; d <= 6; d++) {
      const scaled = step * Math.pow(10, d);
      if (Math.abs(scaled - Math.round(scaled)) < 1e-9) return d;
    }
    return 6;
  }

  function tickLabel(v, dec) {
    if (Math.abs(v) < 1e-12) return '0';
    let s = v.toFixed(dec);
    if (dec > 0) s = s.replace(/\.?0+$/, '');
    return s.replace('-', '\u2212');
  }

  function svgEl(tag, attrs, parent) {
    const node = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      for (const k in attrs) {
        if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      }
    }
    if (parent) parent.appendChild(node);
    return node;
  }

  function svgText(parent, x, y, str, attrs) {
    const node = svgEl('text', Object.assign({ x, y }, attrs), parent);
    node.textContent = str;
    return node;
  }

  function parseNumber(str) {
    const t = String(str).trim();
    if (!t) return NaN;
    const n = Number(t);
    return Number.isFinite(n) ? n : NaN;
  }

  /* ---------- theme ----------------------------------------------------- */

  const store = {
    get() {
      try { return localStorage.getItem(THEME_KEY); } catch (e) { return null; }
    },
    set(value) {
      try { localStorage.setItem(THEME_KEY, value); } catch (e) { /* ignore */ }
    },
  };

  const systemLight = window.matchMedia('(prefers-color-scheme: light)');

  function initialTheme() {
    const saved = store.get();
    if (saved === 'light' || saved === 'dark') return saved;
    return systemLight.matches ? 'light' : 'dark';
  }

  let theme = initialTheme();

  function applyTheme(next, persist) {
    theme = next;
    document.documentElement.setAttribute('data-theme', theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#070b14' : '#f3f5fa');
    document.querySelectorAll('.theme-toggle button').forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.theme === theme));
    });
    if (persist) store.set(theme);
    if (state.data) render();
  }

  document.querySelectorAll('.theme-toggle button').forEach((btn) => {
    btn.addEventListener('click', () => applyTheme(btn.dataset.theme, true));
  });

  systemLight.addEventListener('change', (event) => {
    if (!store.get()) applyTheme(event.matches ? 'light' : 'dark', false);
  });

  /* ---------- Fortescue transform --------------------------------------- */

  function readInputs() {
    const vals = {};
    const errors = [];

    for (const p of PHASES) {
      const magEl = document.querySelector(p.magSel);
      const angEl = document.querySelector(p.angSel);
      magEl.classList.remove('invalid');
      angEl.classList.remove('invalid');

      const mag = parseNumber(magEl.value);
      const ang = parseNumber(angEl.value);

      if (!Number.isFinite(mag)) {
        magEl.classList.add('invalid');
        errors.push(`${p.label} magnitude must be a number.`);
      }
      if (!Number.isFinite(ang)) {
        angEl.classList.add('invalid');
        errors.push(`${p.label} angle must be a number.`);
      }
      vals[p.key] = { mag, ang };
    }

    if (errors.length) {
      errEl.textContent = errors[0];
      return null;
    }
    errEl.textContent = '';

    const Va = fromPolar(vals.a.mag, vals.a.ang);
    const Vb = fromPolar(vals.b.mag, vals.b.ang);
    const Vc = fromPolar(vals.c.mag, vals.c.ang);

    const V0 = cScale(cAdd(cAdd(Va, Vb), Vc), 1 / 3);
    const V1 = cScale(cAdd(cAdd(Va, cMul(A_OP, Vb)), cMul(A2_OP, Vc)), 1 / 3);
    const V2 = cScale(cAdd(cAdd(Va, cMul(A2_OP, Vb)), cMul(A_OP, Vc)), 1 / 3);

    return { vals, Va, Vb, Vc, V0, V1, V2 };
  }

  function buildArrows(d) {
    const seq = {
      a: { v1: d.V1, v2: d.V2 },
      b: { v1: cMul(d.V1, A2_OP), v2: cMul(d.V2, A_OP) },
      c: { v1: cMul(d.V1, A_OP), v2: cMul(d.V2, A2_OP) },
    };

    return {
      input: [
        { from: ORIGIN, vec: d.Va, label: 'Va' },
        { from: ORIGIN, vec: d.Vb, label: 'Vb' },
        { from: ORIGIN, vec: d.Vc, label: 'Vc' },
      ],
      pos: ['a', 'b', 'c'].map((k) => ({ from: ORIGIN, vec: seq[k].v1, label: `V1${k}` })),
      neg: ['a', 'b', 'c'].map((k) => ({ from: seq[k].v1, vec: seq[k].v2, label: `V2${k}` })),
      zero: ['a', 'b', 'c'].map((k) => ({
        from: cAdd(seq[k].v1, seq[k].v2),
        vec: d.V0,
        label: `V0${k}`,
      })),
    };
  }

  function computeRadius(arrows) {
    let max = 0;
    for (const layer of Object.values(arrows)) {
      for (const a of layer) {
        const tip = cAdd(a.from, a.vec);
        max = Math.max(max, Math.hypot(tip.re, tip.im), Math.hypot(a.from.re, a.from.im));
      }
    }
    return Math.max(1, niceCeil(max * 1.18));
  }

  function updateReadouts(d) {
    const sequences = [
      { index: 0, z: d.V0 },
      { index: 1, z: d.V1 },
      { index: 2, z: d.V2 },
    ];

    for (const { index, z } of sequences) {
      const p = toPolar(z);
      document.getElementById(`mag${index}`).textContent = fixed(p.mag, 3);
      document.getElementById(`ang${index}`).textContent = `${fixed(p.mag < 5e-9 ? 0 : p.ang, 2)}\u00b0`;
      document.getElementById(`rect${index}`).textContent = formatRect(z);
    }

    metaEl.textContent = PHASES
      .map((p) => {
        const v = d.vals[p.key];
        return `${p.label} ${fixed(v.mag, 2)} \u2220 ${fixed(v.ang, 2)}\u00b0`;
      })
      .join('   \u00b7   ');
  }

  function setInputs(preset) {
    for (const p of PHASES) {
      document.querySelector(p.magSel).value = preset[p.key][0];
      document.querySelector(p.angSel).value = preset[p.key][1];
    }
  }

  function update(options) {
    const opts = options || {};
    const d = readInputs();
    if (!d) return false;

    state.data = d;
    state.arrows = buildArrows(d);
    state.baseRadius = computeRadius(state.arrows);
    if (opts.fit) {
      state.zoom = 1;
      state.pan = { x: 0, y: 0 };
    }

    updateReadouts(d);
    render();
    return true;
  }

  /* ---------- drawing --------------------------------------------------- */

  function drawArrow(parent, item, color, width, showLabel, X, Y, palette) {
    const x1 = X(item.from.re);
    const y1 = Y(item.from.im);
    const x2 = X(item.from.re + item.vec.re);
    const y2 = Y(item.from.im + item.vec.im);
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 0.75) return;

    const ux = dx / len;
    const uy = dy / len;
    const head = Math.min(13, Math.max(5, len * 0.32));
    const half = head * 0.42;
    const bx = x2 - ux * head;
    const by = y2 - uy * head;

    const g = svgEl('g', null, parent);
    const title = svgEl('title', null, g);
    const polar = toPolar(item.vec);
    title.textContent = `${item.label} = ${fixed(polar.mag, 3)} \u2220 ${fixed(polar.ang, 2)}\u00b0  (${formatRect(item.vec)})`;

    svgEl('line', {
      x1,
      y1,
      x2: bx,
      y2: by,
      stroke: color,
      'stroke-width': width,
      'stroke-linecap': 'round',
    }, g);

    svgEl('polygon', {
      points: [
        `${x2.toFixed(2)},${y2.toFixed(2)}`,
        `${(bx - uy * half).toFixed(2)},${(by + ux * half).toFixed(2)}`,
        `${(bx + uy * half).toFixed(2)},${(by - ux * half).toFixed(2)}`,
      ].join(' '),
      fill: color,
    }, g);

    if (showLabel) {
      const lx = x2 + ux * 14;
      const ly = y2 + uy * 14;
      const anchor = Math.abs(ux) < 0.35 ? 'middle' : ux > 0 ? 'start' : 'end';
      svgText(g, lx, ly, item.label, {
        fill: color,
        'font-size': 11,
        'font-weight': 600,
        'font-family': FONT,
        'text-anchor': anchor,
        'dominant-baseline': 'central',
        stroke: palette.halo,
        'stroke-width': 3.5,
        'paint-order': 'stroke',
        'stroke-linejoin': 'round',
      });
    }
  }

  function render() {
    if (!state.data || !state.arrows) return;

    const palette = PLOT_THEMES[theme] || PLOT_THEMES.dark;
    const zoom = state.zoom;
    const R = state.baseRadius * zoom;
    const scale = INNER / R;
    state.scale = scale;

    const X = (x) => CX + (x - state.pan.x) * scale;
    const Y = (y) => CY - (y - state.pan.y) * scale;

    svg.replaceChildren();

    /* defs */
    const defs = svgEl('defs', null, svg);

    const bgGradient = svgEl('linearGradient', {
      id: 'bgGrad', x1: '0', y1: '0', x2: '0', y2: '1',
    }, defs);
    svgEl('stop', { offset: '0%', 'stop-color': palette.bgTop }, bgGradient);
    svgEl('stop', { offset: '100%', 'stop-color': palette.bgBottom }, bgGradient);

    const glow = svgEl('radialGradient', {
      id: 'glowGrad', cx: '50%', cy: '45%', r: '65%',
    }, defs);
    svgEl('stop', {
      offset: '0%', 'stop-color': palette.glow, 'stop-opacity': palette.glowOpacity,
    }, glow);
    svgEl('stop', {
      offset: '100%', 'stop-color': palette.glow, 'stop-opacity': '0',
    }, glow);

    const clip = svgEl('clipPath', { id: 'plotClip' }, defs);
    svgEl('rect', { x: PLOT_X, y: PLOT_Y, width: SIDE, height: SIDE }, clip);

    /* background */
    svgEl('rect', { x: 0, y: 0, width: W, height: H, fill: palette.bgBottom }, svg);
    svgEl('rect', { x: 0, y: 0, width: W, height: H, fill: 'url(#bgGrad)' }, svg);
    svgEl('rect', {
      x: PLOT_X, y: PLOT_Y, width: SIDE, height: SIDE,
      fill: palette.plotFill,
    }, svg);
    svgEl('rect', {
      x: PLOT_X, y: PLOT_Y, width: SIDE, height: SIDE,
      fill: 'url(#glowGrad)',
    }, svg);

    /* visible world bounds */
    const xmin = state.pan.x - R;
    const xmax = state.pan.x + R;
    const ymin = state.pan.y - R;
    const ymax = state.pan.y + R;

    const step = niceStep((2 * R) / 10);
    const dec = tickDecimals(step);
    const kx0 = Math.ceil(xmin / step);
    const kx1 = Math.floor(xmax / step);
    const ky0 = Math.ceil(ymin / step);
    const ky1 = Math.floor(ymax / step);

    /* grid */
    const grid = svgEl('g', { 'clip-path': 'url(#plotClip)' }, svg);

    for (let k = kx0; k <= kx1; k++) {
      const px = X(k * step);
      svgEl('line', {
        x1: px, y1: PLOT_Y, x2: px, y2: PLOT_Y + SIDE,
        stroke: palette.grid, 'stroke-width': 1,
      }, grid);
    }
    for (let k = ky0; k <= ky1; k++) {
      const py = Y(k * step);
      svgEl('line', {
        x1: PLOT_X, y1: py, x2: PLOT_X + SIDE, y2: py,
        stroke: palette.grid, 'stroke-width': 1,
      }, grid);
    }

    /* axes */
    if (xmin <= 0 && xmax >= 0) {
      svgEl('line', {
        x1: X(0), y1: PLOT_Y, x2: X(0), y2: PLOT_Y + SIDE,
        stroke: palette.axis, 'stroke-width': 1.2,
      }, grid);
    }
    if (ymin <= 0 && ymax >= 0) {
      svgEl('line', {
        x1: PLOT_X, y1: Y(0), x2: PLOT_X + SIDE, y2: Y(0),
        stroke: palette.axis, 'stroke-width': 1.2,
      }, grid);
    }

    /* tick labels */
    for (let k = kx0; k <= kx1; k++) {
      const v = k * step;
      svgText(svg, X(v), PLOT_Y + SIDE + 20, tickLabel(v, dec), {
        fill: palette.tick,
        'font-size': 10.5,
        'font-family': MONO,
        'text-anchor': 'middle',
      });
    }
    for (let k = ky0; k <= ky1; k++) {
      const v = k * step;
      svgText(svg, PLOT_X - 10, Y(v) + 3.5, tickLabel(v, dec), {
        fill: palette.tick,
        'font-size': 10.5,
        'font-family': MONO,
        'text-anchor': 'end',
      });
    }

    /* axis captions */
    svgText(svg, PLOT_X + SIDE, PLOT_Y + SIDE + 46, 'REAL', {
      fill: palette.caption,
      'font-size': 10,
      'font-weight': 600,
      'font-family': FONT,
      'letter-spacing': '0.18em',
      'text-anchor': 'end',
    });
    svgText(svg, 40, CY, 'IMAGINARY', {
      fill: palette.caption,
      'font-size': 10,
      'font-weight': 600,
      'font-family': FONT,
      'letter-spacing': '0.18em',
      'text-anchor': 'middle',
      transform: `rotate(-90 40 ${CY})`,
    });

    /* plot border */
    svgEl('rect', {
      x: PLOT_X, y: PLOT_Y, width: SIDE, height: SIDE,
      fill: 'none', stroke: palette.border, 'stroke-width': 1,
    }, svg);

    /* origin */
    if (xmin <= 0 && xmax >= 0 && ymin <= 0 && ymax >= 0) {
      svgEl('circle', {
        cx: X(0), cy: Y(0), r: 3,
        fill: palette.origin, stroke: palette.bgBottom, 'stroke-width': 2,
      }, svg);
    }

    /* arrows */
    const layers = [
      { key: 'input', items: state.arrows.input, color: palette.input, width: 2, label: true },
      { key: 'pos', items: state.arrows.pos, color: palette.pos, width: 2.2, label: true },
      { key: 'neg', items: state.arrows.neg, color: palette.neg, width: 2.2, label: true },
      { key: 'zero', items: state.arrows.zero, color: palette.zero, width: 2.2, label: false },
    ];

    for (const layer of layers) {
      if (!state.visible[layer.key]) continue;
      const group = svgEl('g', { 'clip-path': 'url(#plotClip)' }, svg);
      for (const item of layer.items) {
        drawArrow(group, item, layer.color, layer.width, layer.label, X, Y, palette);
      }
    }
  }

  /* ---------- view interaction ------------------------------------------ */

  function fitView() {
    state.zoom = 1;
    state.pan = { x: 0, y: 0 };
    render();
  }

  function eventPoint(event) {
    const rect = svg.getBoundingClientRect();
    return {
      px: ((event.clientX - rect.left) / rect.width) * W,
      py: ((event.clientY - rect.top) / rect.height) * H,
    };
  }

  function screenToWorld(px, py) {
    return {
      x: state.pan.x + (px - CX) / state.scale,
      y: state.pan.y - (py - CY) / state.scale,
    };
  }

  function updateReadout(px, py) {
    const w = screenToWorld(px, py);
    readoutEl.textContent = `x = ${w.x.toFixed(2)}   y = ${w.y.toFixed(2)}`;
  }

  svg.addEventListener('wheel', (event) => {
    if (!state.data) return;
    event.preventDefault();

    const { px, py } = eventPoint(event);
    const before = screenToWorld(px, py);
    const factor = Math.exp(event.deltaY * 0.0012);
    const nextZoom = clamp(state.zoom * factor, 0.08, 12);
    if (nextZoom === state.zoom) return;

    state.zoom = nextZoom;
    const newScale = INNER / (state.baseRadius * state.zoom);
    state.pan.x = before.x - (px - CX) / newScale;
    state.pan.y = before.y + (py - CY) / newScale;

    render();
    updateReadout(px, py);
  }, { passive: false });

  let drag = null;
  const touches = new Map();
  let pinch = null;

  function startPinch() {
    if (touches.size < 2) return;
    const [p1, p2] = [...touches.values()];
    const mid = { px: (p1.px + p2.px) / 2, py: (p1.py + p2.py) / 2 };
    pinch = {
      distance: Math.hypot(p1.px - p2.px, p1.py - p2.py) || 1,
      zoom: state.zoom,
      world: screenToWorld(mid.px, mid.py),
    };
  }

  function updatePinch() {
    if (!pinch || touches.size < 2) return;
    const [p1, p2] = [...touches.values()];
    const distance = Math.hypot(p1.px - p2.px, p1.py - p2.py) || 1;
    const mid = { px: (p1.px + p2.px) / 2, py: (p1.py + p2.py) / 2 };

    state.zoom = clamp(pinch.zoom * (distance / pinch.distance), 0.08, 12);
    const scale = INNER / (state.baseRadius * state.zoom);
    state.pan.x = pinch.world.x - (mid.px - CX) / scale;
    state.pan.y = pinch.world.y + (mid.py - CY) / scale;
    render();
  }

  svg.addEventListener('pointerdown', (event) => {
    if (!state.data || (event.pointerType !== 'touch' && event.button !== 0)) return;
    const p = eventPoint(event);

    if (event.pointerType === 'touch') {
      touches.set(event.pointerId, p);
      svg.setPointerCapture(event.pointerId);
      if (touches.size === 2) {
        drag = null;
        svg.classList.remove('dragging');
        startPinch();
      } else if (touches.size === 1) {
        drag = {
          id: event.pointerId,
          px: p.px,
          py: p.py,
          pan: { x: state.pan.x, y: state.pan.y },
        };
        svg.classList.add('dragging');
      }
      event.preventDefault();
      return;
    }

    drag = {
      id: event.pointerId,
      px: p.px,
      py: p.py,
      pan: { x: state.pan.x, y: state.pan.y },
    };
    svg.setPointerCapture(event.pointerId);
    svg.classList.add('dragging');
    event.preventDefault();
  });

  svg.addEventListener('pointermove', (event) => {
    const p = eventPoint(event);

    if (event.pointerType === 'touch' && touches.has(event.pointerId)) {
      touches.set(event.pointerId, p);
      if (pinch) {
        updatePinch();
        return;
      }
    }

    if (drag && drag.id === event.pointerId) {
      state.pan.x = drag.pan.x - (p.px - drag.px) / state.scale;
      state.pan.y = drag.pan.y + (p.py - drag.py) / state.scale;
      render();
    }
    updateReadout(p.px, p.py);
  });

  function endDrag(event) {
    if (event.pointerType === 'touch') {
      touches.delete(event.pointerId);
      if (pinch && touches.size < 2) pinch = null;
    }
    if (!drag || drag.id !== event.pointerId) return;
    drag = null;
    svg.classList.remove('dragging');
  }

  svg.addEventListener('pointerup', endDrag);
  svg.addEventListener('pointercancel', endDrag);
  svg.addEventListener('pointerleave', () => {
    if (!drag && !pinch) readoutEl.textContent = 'x = \u2014   y = \u2014';
  });
  svg.addEventListener('dblclick', fitView);

  /* ---------- export ---------------------------------------------------- */

  function serializeSVG() {
    const clone = svg.cloneNode(true);
    clone.setAttribute('xmlns', SVG_NS);
    clone.setAttribute('width', W);
    clone.setAttribute('height', H);
    clone.setAttribute('font-family', FONT);
    return new XMLSerializer().serializeToString(clone);
  }

  function download(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  document.getElementById('svgBtn').addEventListener('click', () => {
    const xml = '<?xml version="1.0" encoding="UTF-8"?>\n' + serializeSVG();
    download(new Blob([xml], { type: 'image/svg+xml;charset=utf-8' }), 'symmetrical-components.svg');
  });

  document.getElementById('pngBtn').addEventListener('click', () => {
    const xml = serializeSVG();
    const url = URL.createObjectURL(new Blob([xml], { type: 'image/svg+xml;charset=utf-8' }));
    const img = new Image();

    img.onload = () => {
      const scale = 2;
      const canvas = document.createElement('canvas');
      canvas.width = W * scale;
      canvas.height = H * scale;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = PLOT_THEMES[theme].bgBottom;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      canvas.toBlob((blob) => {
        if (blob) download(blob, 'symmetrical-components.png');
      }, 'image/png');
    };

    img.onerror = () => URL.revokeObjectURL(url);
    img.src = url;
  });

  /* ---------- controls -------------------------------------------------- */

  document.getElementById('fitBtn').addEventListener('click', fitView);

  document.getElementById('plotBtn').addEventListener('click', () => {
    update({ fit: true });
  });

  document.getElementById('resetBtn').addEventListener('click', () => {
    setInputs(DEFAULTS);
    update({ fit: true });
  });

  for (const p of PHASES) {
    for (const sel of [p.magSel, p.angSel]) {
      const input = document.querySelector(sel);
      input.addEventListener('input', () => update());
      input.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          if (update({ fit: true })) input.blur();
        }
      });
    }
  }

  presetEl.addEventListener('change', () => {
    const preset = PRESETS[presetEl.value];
    presetEl.value = '';
    if (!preset) return;
    setInputs(preset);
    update({ fit: true });
  });

  document.querySelectorAll('.legend-item').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.group;
      state.visible[key] = !state.visible[key];
      btn.setAttribute('aria-pressed', String(state.visible[key]));
      render();
    });
  });

  /* ---------- boot ------------------------------------------------------ */

  applyTheme(theme, false);
  setInputs(DEFAULTS);
  update({ fit: true });
})();
