---
id: bash-source-word-as-argument-silence
language: bash
category: trap
expectation: silence
cites: "POSIX.1-2024 Shell Command Language 2.9.1, simple commands"
---

## Rule

Only the first word of a command names what runs; further on `source` is an argument.

## Files

```bash path=app/a.sh
echo source "${0%/*}/../lib/x.sh"
type source
```

```bash path=lib/x.sh
```

## Expect

- silence
