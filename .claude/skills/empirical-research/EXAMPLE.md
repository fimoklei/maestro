# Worked example (illustrative repo)

**Input** — `/empirical-research Should we ignore URL fragments when deduplicating bookmarks?`

**Output**

Merge repeat saves without losing a section. Check a repeat, a different section, then two aliases and stop.

- Python set of bookmark keys for `/guide#install` twice, then `/guide#usage` once. Full URLs gave two keys. Applying `url.split("#", 1)[0]` gave one.
- Both rules support merging repeat saves (`goals.md §Imports`). Ignoring fragments violates “preserve every saved section” (`principles.md §Navigation`). Full URLs preserve both.
- The strongest case for stripping is two anchors that lead to the same place. For `<h2 id="install"><span id="setup">Install</span></h2>`, full URLs kept two keys for one section. Stripping kept one. How often this happens in real imports is unknown.

**Reject** blanket stripping. High confidence because one lost section breaks the explicit rule. Reverse if the product changes its unit of saving from a section to a page.
