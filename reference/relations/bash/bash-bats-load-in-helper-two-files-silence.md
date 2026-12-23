---
id: bash-bats-load-in-helper-two-files-silence
language: bash
category: trap
expectation: silence
cites: "review of the design of shell scripts 2026-12-22, load in a helper"
---

## Rule

bats counts from the folder of the test, not of the helper, and two files of the project fit.

## Files

```bash path=app/helpers/h.bash
load ../lib/x
```

```bash path=app/lib/x.bash owner=lib
```

```bash path=two/lib/x.bash owner=two
```

## Expect

- silence
- app/helpers/h.bash:1 answers ambiguous app/lib/x.bash, two/lib/x.bash
