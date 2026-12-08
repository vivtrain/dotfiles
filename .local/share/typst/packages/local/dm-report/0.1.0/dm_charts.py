"""Davis Mechatronics chart helpers: SVG charts in the report series palette.

Reads palette.json beside this file (shared with the dm-report Typst template), so chart colors and
page colors stay in step. Each function returns an SVG string; write it to a file and place it with
#chart(...) in Typst. Pass theme="light" or "dark".

    import sys; sys.path.insert(0, str(Path.home() / ".local/share/typst/packages/local/dm-report/0.1.0"))
    import dm_charts as dc
    Path("charts/light/err.svg").write_text(dc.line({"tf1": [..], ...}, x=[1..12], theme="light"))

Rules (dataviz skill): slots in fixed order, never cycled; scatter keeps to 3 series; one y-axis;
text in text colors, never series colors; thin marks, 2px gaps between filled segments.
"""
import json
from pathlib import Path

PALETTE = json.loads((Path(__file__).parent / "palette.json").read_text())


def theme(name):
    t = dict(PALETTE["themes"][name])
    t["series"] = PALETTE[name]
    return t


W, H = 336, 214
ML, MR, MT, MB = 34, 44, 10, 24


def _svg(t, body, w=W, h=H):
    return (f'<svg viewBox="0 0 {w} {h}" width="{w}" height="{h}" xmlns="http://www.w3.org/2000/svg">'
            f'<style>.ax{{font-family:"IBM Plex Mono";font-weight:500;font-size:7.5px;fill:{t["text2"]}}}'
            f'.lb{{font-family:"IBM Plex Sans";font-weight:500;font-size:8px;fill:{t["text"]}}}'
            f'.lv{{font-family:"IBM Plex Mono";font-weight:600;font-size:7.5px;fill:{t["text"]}}}</style>{"".join(body)}</svg>')


def _nice_ticks(lo, hi, n=4):
    """Ticks from a round number at or below lo to one at or above hi, about n intervals."""
    import math
    raw = (hi - lo) / n or 1
    mag = 10 ** math.floor(math.log10(raw))
    best = None
    for m in (1, 1.5, 2, 2.5, 3, 5, 10):
        step = m * mag
        if step < raw:
            continue
        start, end = math.floor(lo / step + 1e-9) * step, math.ceil(hi / step - 1e-9) * step
        over = (end - hi) + (lo - start)
        if best is None or over < best[0] - 1e-9:
            best = (over, start, end, step)
    _, start, end, step = best
    k = round((end - start) / step)
    return [round(start + i * step, 6) for i in range(k + 1)]


def _fmt(v):
    return f"{v:g}"


def line(series, x, theme="light", ymax=None, xlabel=lambda v: v, end_label=lambda v: f"{v:.0f}"):
    """series: {name: [y...]} in slot order. Lines named at their ends (no legend)."""
    t = globals()["theme"](theme)
    s = t["series"]
    top = ymax or max(max(v) for v in series.values())
    yt = _nice_ticks(0, top)
    top = yt[-1]
    x0, x1 = x[0], x[-1]
    sx = lambda v: ML + (v - x0) / (x1 - x0) * (W - ML - MR)
    sy = lambda v: MT + (1 - v / top) * (H - MT - MB)
    g = []
    for y in yt:
        g.append(f'<line x1="{ML}" x2="{W-MR}" y1="{sy(y):.1f}" y2="{sy(y):.1f}" stroke="{t["grid"]}" stroke-width="0.8"/>')
        g.append(f'<text x="{ML-5}" y="{sy(y)+3:.1f}" text-anchor="end" class="ax">{_fmt(y)}</text>')
    for v in [x[0], x[len(x) // 3], x[2 * len(x) // 3], x[-1]]:
        g.append(f'<text x="{sx(v):.1f}" y="{H-MB+13}" text-anchor="middle" class="ax">{xlabel(v)}</text>')
    g.append(f'<line x1="{ML}" x2="{W-MR}" y1="{H-MB}" y2="{H-MB}" stroke="{t["axis"]}" stroke-width="1"/>')
    ends = []
    for i, (name, ys) in enumerate(series.items()):
        pts = " ".join(f"{sx(a):.1f},{sy(b):.1f}" for a, b in zip(x, ys))
        g.append(f'<polyline points="{pts}" fill="none" stroke="{s[i]}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>')
        ends.append([sy(ys[-1]), i, name, ys[-1]])
    ends.sort()
    for k in range(1, len(ends)):
        ends[k][0] = max(ends[k][0], ends[k - 1][0] + 10)
    for Y, i, name, v in ends:
        g.append(f'<circle cx="{sx(x1)+7:.1f}" cy="{Y:.1f}" r="3" fill="{s[i]}"/>')
        g.append(f'<text x="{sx(x1)+13:.1f}" y="{Y+3:.1f}" class="lb">{name} {end_label(v)}</text>')
    return _svg(t, g)


def stacked(series, cats, theme="light", legend_cols=4):
    """series: {name: [v per cat]} in slot order (up to 8). Totals on top, legend below."""
    t = globals()["theme"](theme)
    s = t["series"]
    w2, mr = W - 10, 10
    n = len(cats)
    band = (w2 - ML - mr) / n
    bw = band * 0.56
    totals = [sum(v[m] for v in series.values()) for m in range(n)]
    yt = _nice_ticks(0, max(totals) * 1.08)
    top = yt[-1]
    rows = -(-len(series) // legend_cols)
    sy = lambda v: MT + (1 - v / top) * (H - MT - MB - 6 - 12 * rows)
    base = sy(0)
    g = []
    for y in yt:
        g.append(f'<line x1="{ML}" x2="{w2-mr}" y1="{sy(y):.1f}" y2="{sy(y):.1f}" stroke="{t["grid"]}" stroke-width="0.8"/>')
        g.append(f'<text x="{ML-5}" y="{sy(y)+3:.1f}" text-anchor="end" class="ax">{_fmt(y)}</text>')
    for m in range(n):
        x = ML + m * band + (band - bw) / 2
        acc = 0
        for i, vals in enumerate(series.values()):
            y0, y1 = sy(acc), sy(acc + vals[m])
            g.append(f'<rect x="{x:.1f}" y="{y1+2:.1f}" width="{bw:.1f}" height="{max(0.0, y0-y1-2):.1f}" fill="{s[i]}"/>')
            acc += vals[m]
        g.append(f'<text x="{x+bw/2:.1f}" y="{sy(totals[m])-3:.1f}" text-anchor="middle" class="lv">{totals[m]:.0f}</text>')
        g.append(f'<text x="{x+bw/2:.1f}" y="{base+11:.1f}" text-anchor="middle" class="ax">{cats[m]}</text>')
    g.append(f'<line x1="{ML}" x2="{w2-mr}" y1="{base}" y2="{base}" stroke="{t["axis"]}" stroke-width="1"/>')
    for i, name in enumerate(series):
        lx = ML + (i % legend_cols) * 74
        ly = H - 12 * rows + 2 + (i // legend_cols) * 12
        g.append(f'<rect x="{lx}" y="{ly-6}" width="8" height="8" rx="2" fill="{s[i]}"/>')
        g.append(f'<text x="{lx+12}" y="{ly+1}" class="lb">{name}</text>')
    return _svg(t, g, w=w2)


def scatter(series, theme="light", xlim=None, ylim=None, xlabel=_fmt, ylabel=_fmt):
    """series: {name: [(x, y)...]}, at most 3 (all-pairs CVD limit). Legend on top."""
    if len(series) > 3:
        raise ValueError("scatter keeps to 3 series: fold the rest into 'Other' or facet")
    t = globals()["theme"](theme)
    s = t["series"]
    xs = [p[0] for v in series.values() for p in v]
    ys = [p[1] for v in series.values() for p in v]
    xt = _nice_ticks(*(xlim or (min(0, min(xs)), max(xs))))
    yt = _nice_ticks(*(ylim or (min(ys), max(ys))))
    sx = lambda v: ML + (v - xt[0]) / (xt[-1] - xt[0]) * (W - ML - 12)
    sy = lambda v: MT + 14 + (1 - (v - yt[0]) / (yt[-1] - yt[0])) * (H - MT - 14 - MB)
    g = []
    for y in yt:
        g.append(f'<line x1="{ML}" x2="{W-12}" y1="{sy(y):.1f}" y2="{sy(y):.1f}" stroke="{t["grid"]}" stroke-width="0.8"/>')
        g.append(f'<text x="{ML-5}" y="{sy(y)+3:.1f}" text-anchor="end" class="ax">{ylabel(y)}</text>')
    for x in xt:
        g.append(f'<text x="{sx(x):.1f}" y="{H-MB+13}" text-anchor="middle" class="ax">{xlabel(x)}</text>')
    g.append(f'<line x1="{ML}" x2="{W-12}" y1="{H-MB}" y2="{H-MB}" stroke="{t["axis"]}" stroke-width="1"/>')
    for i, pts in enumerate(series.values()):
        for a, b in pts:
            g.append(f'<circle cx="{sx(a):.1f}" cy="{sy(b):.1f}" r="4" fill="{s[i]}" stroke="{t["page"]}" stroke-width="1.5"/>')
    for i, name in enumerate(series):
        lx = ML + i * 82
        g.append(f'<circle cx="{lx+4}" cy="{MT+2}" r="4" fill="{s[i]}"/>')
        g.append(f'<text x="{lx+12}" y="{MT+5}" class="lb">{name}</text>')
    return _svg(t, g)


def highlight_bars(values, highlight, theme="light", unit="", xmax=None):
    """values: {label: v}. One bar in the theme's highlight color, the rest muted; every bar labelled."""
    t = globals()["theme"](theme)
    keys = list(values)
    bh, gap = 20, 12
    h2 = MT + len(keys) * (bh + gap) + 6
    xt = _nice_ticks(0, xmax or max(values.values()), n=3)
    sx = lambda v: 40 + v / xt[-1] * (W - 80)
    g = []
    for x in xt:
        g.append(f'<line x1="{sx(x):.1f}" x2="{sx(x):.1f}" y1="{MT-4}" y2="{h2-14}" stroke="{t["grid"]}" stroke-width="0.8"/>')
        g.append(f'<text x="{sx(x):.1f}" y="{h2-4}" text-anchor="middle" class="ax">{_fmt(x)}{unit}</text>')
    for k, u in enumerate(keys):
        y = MT + k * (bh + gap)
        hi = u == highlight
        x0, x1 = sx(0), sx(values[u])
        g.append(f'<path d="M{x0},{y} H{x1-4} Q{x1},{y} {x1},{y+4} V{y+bh-4} Q{x1},{y+bh} {x1-4},{y+bh} H{x0} Z" fill="{t["hi"] if hi else t["lo"]}"/>')
        g.append(f'<text x="34" y="{y+bh/2+3}" text-anchor="end" class="lb" style="font-weight:{700 if hi else 500}">{u}</text>')
        g.append(f'<text x="{x1+5:.1f}" y="{y+bh/2+3}" class="lv">{values[u]:.1f}</text>')
    return _svg(t, g, h=h2)
