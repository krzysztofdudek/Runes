---
id: bash-dot-bare-name-edge
language: bash
category: trap
expectation: edge
cites: "POSIX.1-2024 dot, a file without a slash; git scripts"
---

## Rule

`.` with a name alone reads the file beside the script under bash, and `source` and `.` are read the same way. One of the two places holds a file of that name.

## Files

```bash path=app/a.sh
. common.sh
```

```bash path=app/common.sh owner=lib
```

## Expect

- app/a.sh:1 -> node:lib
- app/a.sh:1 answers resolved app/common.sh
