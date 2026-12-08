// dm-report: Davis Mechatronics report template.
//
//   #import "@local/dm-report:0.1.0": *
//   #show: report.with(title: [...], theme: sys.inputs.at("theme", default: "light"), ...)
//   = Section            (level 1: section heading with a rule)
//   #chart([Title], [Subtitle], image("charts/x.svg"))
//
// The series palette lives in palette.json, shared with the Python chart scripts
// (dm_charts.py): one source of truth for both. Validated with the dataviz skill.

#let palette = json("palette.json")
#let _hex(d) = d.pairs().map(((k, v)) => (k, rgb(v))).to-dict()
#let themes = (
  light: _hex(palette.themes.light) + (series: palette.light.map(rgb), logo: image("assets/logo-on-light.png", height: 0.86in)),
  dark: _hex(palette.themes.dark) + (series: palette.dark.map(rgb), logo: image("assets/logo-on-dark.png", height: 0.86in)),
)
#let series-names = palette.names

#let _theme = state("dm-theme", "light")
#let _t() = themes.at(_theme.get())

#let sans = "IBM Plex Sans"
#let mono = "IBM Plex Mono"

// Small-caps-style mono label: kickers, header tag, table heads, meta labels.
#let label-text(body, size: 7pt, tracking: 0.2em) = context text(font: mono, size: size, tracking: tracking, fill: _t().text2, upper(body))

// Where the content ends, against the page budget. Read it with
//   typst eval 'query(<dm-fit>).first().value' --in report.typ
// and a budget overrun fails the compile with how much to cut.
#let _top = 0.4in
#let _usable = 11in - 0.4in - 0.62in
#let _line = 8.4pt * 1.48
#let _fit(budget) = context {
  let end = locate(<dm-end>).position()
  let used = end.y - _top
  let fill = calc.round(used / _usable, digits: 2)
  let info = (pages: end.page, last-page-fill: fill, budget: budget)
  [#metadata(info)<dm-fit>]
  if budget != none and end.page > budget {
    let over = (end.page - budget - 1) * _usable + used
    panic("over the " + str(budget) + "-page budget by " + str(calc.round(over.inches(), digits: 2)) + " in (~" + str(calc.ceil(over / _line)) + " lines of body text)")
  }
}

// The report. Use as a show rule: #show: report.with(...)
#let report(
  title: none,
  kicker: none,
  lede: none,
  tag: none, // right of the logo, e.g. [Terabase · field telehandlers \ Internal engineering plan]
  meta: (), // ((label, value), ...) in the strip under the lede
  date: none,
  footer-title: none,
  classification: "Internal",
  theme: "light",
  pages: none, // page budget: compiling fails when the content runs past it
  body,
) = {
  let t = themes.at(theme)
  _theme.update(theme)
  set document(title: if type(title) == str { title } else { none })
  set page(
    paper: "us-letter",
    fill: t.page,
    margin: (x: 0.55in, top: 0.4in, bottom: 0.62in),
    footer: {
      set text(font: mono, size: 6.4pt, tracking: 0.08em, fill: t.text2)
      line(length: 100%, stroke: 0.6pt + t.rule)
      v(-4pt)
      grid(
        columns: (1fr, auto),
        upper[Davis Mechatronics · #classification],
        context upper[#footer-title · #date · #counter(page).display("1 / 1", both: true)],
      )
    },
  )
  set text(font: sans, size: 8.4pt, fill: t.text)
  set par(leading: 0.48em, spacing: 0.75em, justify: false)
  set list(indent: 0.4em, spacing: 0.5em)
  set enum(indent: 0.4em, spacing: 0.5em)
  set table(stroke: (_, y) => (bottom: if y == 0 { 0.6pt + t.lo } else { 0.4pt + t.grid }), inset: (x: 4pt, y: 3pt))
  show table.cell.where(y: 0): it => text(font: mono, size: 6.2pt, tracking: 0.08em, fill: t.text2, upper(it))
  show raw: set text(font: mono, size: 7.5pt)
  show heading.where(level: 1): it => block(
    above: 0.16in, below: 0.07in, width: 100%,
    stroke: (bottom: 0.6pt + t.strong-rule), inset: (bottom: 3pt),
    text(size: 10.6pt, weight: 700, fill: t.head, it.body),
  )
  show heading.where(level: 2): it => block(above: 0.1in, below: 0.04in, text(size: 8.6pt, weight: 600, fill: t.head, it.body))
  show strong: set text(fill: t.head) if theme == "light"

  // Masthead: logo (>= 0.75in tall in print, clear space kept by the grid gap) and tag.
  block(width: 100%, stroke: (bottom: 0.6pt + t.rule), inset: (bottom: 0.13in), grid(
    columns: (1fr, auto), align: (left + horizon, right + horizon),
    move(dx: -0.07in, t.logo),
    if tag != none { set par(leading: 0.7em); align(right, label-text(tag)) },
  ))
  if kicker != none { v(0.04in); label-text(kicker, tracking: 0.22em) }
  if title != none { block(above: 0.06in, below: 0.08in, text(size: 19pt, weight: 700, fill: t.head, tracking: -0.02em, title)) }
  if lede != none { block(below: 0.08in, text(size: 8.7pt, lede)) }
  if meta.len() > 0 {
    block(width: 100%, stroke: (top: 1.2pt + t.strong-rule, bottom: 0.6pt + t.rule), inset: (y: 0.05in), {
      set text(font: mono, size: 7pt)
      stack(dir: ltr, spacing: 0.3in, ..meta.map(((l, v)) => stack(spacing: 3pt, label-text(l, size: 6.2pt, tracking: 0.14em), v)))
    })
  }
  body
  [#metadata(none)<dm-end>]
  _fit(pages)
}

// Left-ruled note on a paper fill.
#let callout(body) = context {
  let t = _t()
  block(width: 100%, fill: t.paper, stroke: (left: 2.5pt + rgb("#a0a538")), inset: (x: 7pt, y: 5pt), above: 0.06in, below: 0.06in, text(size: 7.8pt, body))
}

// A chart with its title and subtitle, kept together on one page.
#let chart(title, sub, img) = context {
  let t = _t()
  block(breakable: false, width: 100%, {
    text(size: 8.6pt, weight: 600, fill: t.head, title)
    v(-4pt)
    text(size: 7pt, fill: t.text2, sub)
    v(-2pt)
    set image(width: 100%)
    img
  })
}

// The series palette as swatches, for legends and palette pages.
#let swatches(columns: 4) = context {
  let t = _t()
  grid(columns: (1fr,) * columns, column-gutter: 10pt, row-gutter: 5pt,
    ..t.series.enumerate().map(((i, c)) => grid(
      columns: (14pt, auto, 1fr), column-gutter: 4pt, align: horizon,
      box(width: 14pt, height: 10pt, radius: 2pt, fill: c),
      [#text(font: mono, weight: 600, fill: t.text2)[#(i + 1)] #text(size: 7.4pt, series-names.at(i))],
      align(right, text(font: mono, size: 6.8pt, fill: t.text2, c.to-hex())),
    )))
}
