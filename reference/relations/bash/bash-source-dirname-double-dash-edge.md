---
id: bash-source-dirname-double-dash-edge
language: bash
category: import
expectation: edge
cites: "POSIX.1-2024 dirname and Utility Syntax Guidelines, --"
---

## Rule

`--` ends the options of `dirname` and changes nothing.

## Files

```bash path=app/a.sh
. "$(dirname -- "$0")/../lib/x.sh"
```

```bash path=lib/x.sh
```

## Expect

- app/a.sh:1 -> node:lib
- app/a.sh:1 answers resolved lib/x.sh
