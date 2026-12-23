---
id: bash-dot-dirname-zero-edge
language: bash
category: import
expectation: edge
cites: "POSIX.1-2024 Shell Command Language 2.5.2, the special parameter 0"
---

## Rule

The folder of `$0` is the folder of the script, and `.` reads the file the path names from there.

## Files

```bash path=app/a.sh
. "$(dirname "$0")/../lib/x.sh"
```

```bash path=lib/x.sh
```

## Expect

- app/a.sh:1 -> node:lib
- app/a.sh:1 answers resolved lib/x.sh
