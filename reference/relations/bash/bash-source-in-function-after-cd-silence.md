---
id: bash-source-in-function-after-cd-silence
language: bash
category: nested
expectation: silence
cites: "review of the design of shell scripts 2026-12-22, a function and a cd of the top level"
---

## Rule

The top level moves the folder, so the folder at the start of a function is unknown.

## Files

```bash path=app/a.sh
f() { . ./y.sh; }
cd "$(dirname "$0")/.."
f
```

```bash path=app/y.sh owner=lib
```

## Expect

- silence
- app/a.sh:1 answers absent unfollowed
