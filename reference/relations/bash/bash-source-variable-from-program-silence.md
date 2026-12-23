---
id: bash-source-variable-from-program-silence
language: bash
category: dynamic
expectation: silence
cites: "the design of shell scripts 2026-12-22, what another program prints"
---

## Rule

What another program prints is nothing to go by, also when a variable carries it.

## Files

```bash path=app/a.sh
P=$(brew --prefix)
. "$P/lib/x.sh"
```

```bash path=lib/x.sh
```

## Expect

- silence
- app/a.sh:2 answers absent unfollowed
