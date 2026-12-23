---
id: bash-source-zero-in-library-silence
language: bash
category: trap
expectation: silence
cites: "POSIX.1-2024 Shell Command Language 2.5.2; research on shell semantics 2026-12-22, $0 in a sourced file"
---

## Rule

In a file that another script reads with `source`, `$0` names that other script. Runes takes the folder of the file itself, finds no `y.sh` beside it and gives no edge from the library.

## Files

```bash path=app/a.sh
. "$(dirname "$0")/../lib/x.sh"
```

```bash path=lib/x.sh
. "$(dirname "$0")/y.sh"
```

```bash path=app/y.sh
```

## Expect

- app/a.sh:1 -> node:lib
- lib/x.sh:1 answers absent unfollowed
