# Symmetrical Components Visualiser

An interactive visualiser for the **Fortescue symmetrical-components transform**. Enter three arbitrary phase phasors as magnitude/angle pairs and see the zero-, positive- and negative-sequence sets broken out in the complex plane.

Two implementations live in this repository:

| Version | Stack | Entry point |
| --- | --- | --- |
| **JavaScript web app** (branch `phasorjs`) | Vanilla JS · SVG · CSS | [`index.html`](index.html) |
| Original desktop app | Python 3 · Tkinter · Matplotlib | [`main/main.py`](main/main.py) |

![Web app, dark theme](docs/webapp-dark.png)

---

## Web app

A zero-dependency static site — no build step, no framework, no network calls.

### Features

- **Live Fortescue transform** — results update as you type; invalid fields are highlighted inline.
- **Interactive square phasor diagram**
  - Original phasors (black/white)
  - Positive sequence from the origin (blue)
  - Negative sequence appended head-to-tail (green)
  - Zero sequence appended to each negative vector (red)
- **Dual themes** — light and dark, with a header toggle. The initial theme follows the OS preference, and the choice is remembered in `localStorage`. The diagram and exported files are theme-aware too.
- **Explore the plane** — scroll to zoom, drag to pan, pinch to zoom on touch devices, double-click to fit, and a live cursor readout.
- **Legend toggles** — show or hide any component set; hovering an arrow reveals its exact value.
- **Export** — one click for a crisp 2× PNG or a vector SVG of the current view.
- **Presets** — balanced positive/negative sets, a single-phase case, and the unbalanced example.
- **Responsive layout** — two-column workspace on desktop, stacked cards on tablets and phones.
- Keyboard friendly (`Enter` plots), accessible labels, and reduced-motion support.

### Run it

```bash
# simplest — just open the file
xdg-open index.html      # macOS: open index.html

# or serve it (recommended, mirrors a static deployment)
python3 -m http.server 8000
# then visit http://localhost:8000
```

Deploy by publishing the repository root with GitHub Pages, Netlify, Vercel, or any static host.

### Controls

| Action | How |
| --- | --- |
| Recompute | Type in any field (or press `Enter` / **Plot diagram**) |
| Zoom | Scroll wheel, or pinch on touch screens |
| Pan | Drag the diagram |
| Fit view | **Fit view** button, or double-click the diagram |
| Toggle a component set | Click its entry in the legend |
| Export | PNG / SVG buttons in the plot header |
| Switch theme | Sun / moon toggle in the header |

### The maths

With the 120° operator `a = 1∠120°`:

```
V₀ = ⅓ (Va + Vb + Vc)
V₁ = ⅓ (Va + a·Vb + a²·Vc)
V₂ = ⅓ (Va + a²·Vb + a·Vc)
```

Phase `b` and `c` sequence quantities are rotated by `a²`/`a` as appropriate, so every head-to-tail chain ends on its corresponding original phasor.

### Project structure

```
index.html          markup + SVG canvas
css/style.css       design tokens, dark & light themes, responsive layout
js/app.js           complex arithmetic, Fortescue transform, SVG renderer,
                    zoom/pan/pinch, theme handling, PNG/SVG export
docs/               web app screenshots
main/main.py        original Tkinter desktop app
test.py             original CLI/MATLAB-style prototype
```

### Light theme

![Web app, light theme](docs/webapp-light.png)

### On mobile

<img src="docs/webapp-mobile.png" alt="Web app on a phone" width="360">

---

## Original desktop app (Python)

The Tkinter version in [`main/main.py`](main/main.py) requires Python 3, Tkinter, NumPy and Matplotlib:

```bash
python3 -m pip install numpy matplotlib
python3 main/main.py
```

![Tkinter screenshot](Screenshot.png)

It offers the same Fortescue breakdown with Matplotlib's navigation toolbar (save, zoom, pan), numeric validation and sequence results in polar form.

---

## License

MIT — see [LICENSE.md](LICENSE.md).
