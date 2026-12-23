---
id: bash-shellcheck-dev-null-keeps-the-path-edge
language: bash
category: import
expectation: edge
cites: "ShellCheck manual, Directives, source=/dev/null"
---

## Rule

`/dev/null` speaks to ShellCheck alone; Runes reads the command as if the line were not there.

## Files

```bash path=app/a.sh
# shellcheck source=/dev/null
. "$(dirname "$0")/../lib/x.sh"
```

```bash path=lib/x.sh
```

## Expect

- app/a.sh:2 -> node:lib
- app/a.sh:2 answers resolved lib/x.sh
