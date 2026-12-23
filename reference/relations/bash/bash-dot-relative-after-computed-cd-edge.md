---
id: bash-dot-relative-after-computed-cd-edge
language: bash
category: trap
expectation: edge
cites: "POSIX.1-2024 cd; the design of shell scripts, one file in the project"
---

## Rule

After a `cd` to a variable the folder is unknown. The path ends in a folder and a name that one file of the project has.

## Files

```bash path=app/a.sh
cd "$WORK"
. ./../lib/x.sh
```

```bash path=lib/x.sh
```

## Expect

- app/a.sh:2 -> node:lib
- app/a.sh:2 answers resolved lib/x.sh
