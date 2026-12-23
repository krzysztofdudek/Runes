---
id: bash-run-program-variable-silence
language: bash
category: dynamic
expectation: silence
cites: "the design of shell scripts 2026-12-22, a command that is only a variable"
---

## Rule

Most commands that are only a variable are programs: it is no use.

## Files

```bash path=app/a.sh
$CC a.c
"$1" b
```

```c path=app/a.c
```

## Expect

- silence
