---
id: bash-shellcheck-source-directive-edge
language: bash
category: import
expectation: edge
cites: "ShellCheck manual, Directives, source="
---

## Rule

The author names the file in the line above the `source`.

## Files

```bash path=app/a.sh
# shellcheck source=lib/x.sh
. "$X/x.sh"
```

```bash path=lib/x.sh
```

## Expect

- app/a.sh:2 -> node:lib
- app/a.sh:2 answers resolved lib/x.sh
