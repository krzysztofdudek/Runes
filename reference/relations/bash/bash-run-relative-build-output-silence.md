---
id: bash-run-relative-build-output-silence
language: bash
category: trap
expectation: silence
cites: "research on shell semantics 2026-12-22, ./configure"
---

## Rule

A program the build makes is not in the project.

## Files

```bash path=app/a.sh
./configure
make
```

## Expect

- silence
- app/a.sh:1 answers absent unfollowed
