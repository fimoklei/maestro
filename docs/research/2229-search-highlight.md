# 2229 — How do Vercel and Linear make a search match stand out in a list row?

Measured 2026-12-14 with agent-browser (Chromium, 1280×633, no login), for
#2229 (spec #2226, Highlight). Logged-in product surfaces (Vercel dashboard,
Linear app) were not reachable; both companies' public docs search was measured
instead. Screenshots: `~/Pictures/maestro/2229-measure/`.

## Finding

Linear marks the match by weight and contrast only: a `<mark>` with no
background, the snippet's muted gray lifted to the primary text colour at
weight 590. Vercel marks nothing: its docs search and the Geist site search
show matched rows in plain text. Neither uses colour or a background. Neither
marks the title; only Linear's description snippet is marked.

## Vercel

**Docs search** (`vercel.com/docs`, Command Menu, query `ploy`):
`vercel-docs-search.png`.

- No highlight element. Each row is two `<span>`s: title 14px / 400 /
  rgb(23,23,23), description 14px / 400 / rgb(77,77,77). No `mark`, `em`,
  `strong` or highlight class in any row.
- Snippet: the server returns an excerpt that can start at the match, cut
  mid-word (`ployments/cancel-a-deployment) DELETE …`), with no leading
  ellipsis. The line is clamped to one line (`-webkit-line-clamp: 1`,
  `overflow: hidden`) and ends in `…`; some excerpts also carry a
  literal `…` from the server.
- Screen reader: the option's name is title plus description as plain text,
  one text node per field.

**Geist site search** (`vercel.com/geist`, ⌘K, query `tton`):
`vercel-geist-search.png`. Rows are one plain text node (`Button`,
`Copy Button`, …), 400 weight, rgb(23,23,23). No highlight; fuzzy
matches such as `Description` appear unmarked.

## Linear

**Docs search** (`linear.app/docs`, Search, queries `riage` and
`cycl`; page in its dark theme): `linear-docs-search.png`,
`linear-docs-search-prefix.png`.

| | Surrounding snippet text | Match |
|---|---|---|
| Element | `span` | `mark` |
| Font weight | 400 | 590 |
| Colour | rgb(138,143,152) (muted) | rgb(247,248,248) (= title colour) |
| Background | none | none (UA yellow overridden) |
| Text decoration | none | none |
| Size | 14px | 14px |

- The title (13px / 400 / rgb(247,248,248)) is never marked, even when it
  contains the query (`Cycles` for `cycl`).
- A prefix query marks only the typed characters and splits the word:
  `<mark>cycl</mark>e`. A typo-tolerant hit (`riage`) marks the whole
  matched word, `Triage`. A mid-word query with no prefix match
  (`ycles`) finds nothing.
- Every match in the snippet is marked, not only the first.
- Snippet: a server excerpt of a few words before and after the match, with a
  literal leading and trailing `…`, on one line (`white-space: nowrap`,
  `overflow: hidden`, `text-overflow: ellipsis`, 21px line). The row is
  two lines: title over snippet.
- Screen reader: the option's accessible name concatenates the text nodes with
  no added space (`… cycle configurations …`), so a split word is still one
  word in the name. Chromium exposes each `mark` as a `mark` node in the
  tree; no `aria-label` is set on the option.

## For #2229

- Linear's treatment matches the spec's no-colour rule: weight up, colour from
  muted to the primary text step, no background. In Maestro terms: medium
  weight and gray 12 on a gray 11 cell.
- Neither company highlights a title; #2229 also marks Name and Category.
  That part has no precedent in these two.
- Linear's leading `…` snippet a few words before the match is the closest
  model for the Description cell. Vercel starts the excerpt at the match,
  mid-word, which reads worse.
- Split text nodes inside one element keep the word whole in the accessible
  name; keep the marked text inside the cell's own text, no `aria-label`.
