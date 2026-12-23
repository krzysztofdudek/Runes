---
id: bash-source-redefined-as-function-silence
language: bash
category: trap
expectation: silence
cites: "Bash Reference Manual 3.7.2, command search: a function comes before a builtin"
---

## Rule

A file that defines a function `source` calls that function.

## Files

```bash path=app/a.sh
source() { echo "$1"; }
source "${BASH_SOURCE%/*}/../lib/x.sh"
```

```bash path=lib/x.sh
```

## Expect

- silence
