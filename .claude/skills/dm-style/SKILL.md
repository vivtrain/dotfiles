---
name: dm-style
description: Davis Mechatronics house style for anything company-facing Vivek asks for: PDFs, reports, HTML pages, slides, plots, charts and diagrams, UI mockups. Logo files and rules, brand colors, the validated chart series palette (light and dark), typography and past reports to copy. Load it before writing any company-facing document or chart, unless Vivek says to skip the style.
---

# Davis Mechatronics style

Apply it by default to anything company-facing I ask you to make: PDFs, reports, HTML pages,
slides, plots and diagrams, UI mockups. Skip it only if I say otherwise.

- Source of truth: `~/Documents/dm/davis-mech_brand-guidelines.pdf`. It has 3 pages: logo formats, logo rules, color.
- Logo and asset files, in `~/Pictures/`, all transparent-background PNGs unless noted:
  - `davis-mech_full-logo_on-light.png` (1139×366): standard logo for white or light backgrounds. Blue wordmark, beige circuit.
  - `davis-mech_full-logo_on-dark.png` (1139×366): reversed logo. White "DAVIS" and gear, so it is invisible on white.
    Place it only on Blue 1 `#163258` or another dark, plain background.
  - `davis-mech_icon_on-light.png` / `davis-mech_icon_on-dark.png` (374×366): gear-plus-circuit icon only.
    Use it only where the full logo doesn't fit or adds nothing, e.g. favicons and small corner marks.
  - `davis-mech_profile-pic_on-light.jpg` / `_on-dark.jpg` (484×484 JPEG, square avatar):
    for avatars and social images, not for documents.
- Logo rules:
  - Use only those four logo configurations: full or icon, each on light or dark.
  - Never recolor, stretch or squish the logo, and never place it on bright, gradient or busy backgrounds.
  - Minimum height is 60px on screen and 0.75in in print.
  - Clear space on every side is at least the height of the "M" in MECHATRONICS.
- Colors:
  - Primary blues, for titles, accents and backgrounds: Blue 1 `#163258` (rgb 22,50,88), Blue 2 `#395a87` (57,90,135).
  - Neutrals, for plain backgrounds, body text and secondary titles: Dark grey `#1f1f1b`, Warm grey `#65665c`,
    Beige `#a6a696`, Cream `#d1d1bd`.
  - Accent greens, used sparingly: Green 1 `#a0a538`, Green 2 `#d1d923`. Never use them for body text.
    Only small bits of text may be green, and only on a dark background.
  - The PDF also gives CMYK values for print work.
- Charts and plots: telling series apart comes first, ahead of brand colors. The brand palette has too little
  contrast and too little variety to color data with.
  - Load the `dataviz` skill before writing any chart code for a report or other company-facing piece, and use its
    method and validated palette for series colors, its validator included.
  - Brand colors go on the chart's frame, not its data: titles in Blue 1, axes and labels in the neutrals.
    A single highlighted series may be Blue 1 against muted others, if it still passes the validator.
  - Never pick series colors from the brand palette just to match it.
  - Series palette (validated with dataviz: light on `#ffffff`, dark on Dark grey `#1f1f1b`). Assign slots 1→8 in
    order, never cycled; a series keeps its color when filters change.
    - Light: 1 steel blue `#2f6db5`, 2 burnt orange `#d9772b`, 3 teal `#1f9e89`, 4 ochre `#a8861c`,
      5 plum `#9b5a9e`, 6 olive `#7f9a2e`, 7 brick `#b8473d`, 8 sky `#4a8fc9`.
    - Dark: the same, except 1 `#3b7cc9` and 5 `#a965ad`. Page `#1f1f1b`, text Cream, on-dark logo.
    - Scatter, bubble and small multiples: slots 1–3 only; more series fold into "Other" or facets.
    - Highlight one series: Blue 1 against Beige in light mode, Cream against Warm grey in dark mode,
      with value labels on every mark, since the muted fill is under 3:1.
    - Sample report showing it all: `~/Documents/dm/reports/20261208_palette-sample_{light,dark}.pdf`.
- Typography: the guide names no font. The guide itself is set in Inter, so use Inter, falling back to system sans,
  with headings in Blue 1 or Warm grey and body text in Dark grey.
- Past reports in `~/Documents/dm/reports/` are examples of the house style.
  They were made with headless Chrome HTML→PDF or with pypdf.

## Page budget measurement (Typst)

The `dm-report` Typst package (`~/.local/share/typst/packages/local/dm-report/0.1.0`) measures where a
report's content ends.
- `#show: report.with(pages: N, ...)` sets a page budget. When the content runs past N pages, `typst compile`
  fails with how far over it is, e.g. `over the 1-page budget by 2.01 in (~12 lines of body text)`, and writes no PDF.
  The line count is approximate; a chart pushed onto the next page counts at its full height.
- `typst eval 'query(<dm-fit>).first().value' --in report.typ` prints the page count, how full the last page is,
  and the budget, e.g. `{"pages":1,"last-page-fill":0.88,"budget":1}`. It works with or without a budget.
