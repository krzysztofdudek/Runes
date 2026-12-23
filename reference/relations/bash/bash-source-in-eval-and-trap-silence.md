---
id: bash-source-in-eval-and-trap-silence
language: bash
category: dynamic
expectation: silence
cites: "POSIX.1-2024 eval and trap"
---

## Rule

Code in a string is not read.

## Files

```bash path=app/a.sh
eval ". ${0%/*}/../lib/x.sh"
trap '. "${0%/*}/../lib/x.sh"' EXIT
```

```bash path=lib/x.sh
```

## Expect

- silence
