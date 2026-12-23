---
id: bash-run-other-language-edge
language: bash
category: usage-site
expectation: edge
cites: "Nix render-manpage.sh"
---

## Rule

A script of another language that a script runs is a use of it.

## Files

```bash path=app/a.sh
node "${0%/*}/../tools/y.mjs"
```

```javascript path=tools/y.mjs
```

## Expect

- app/a.sh:1 -> node:tools
- app/a.sh:1 answers resolved tools/y.mjs
