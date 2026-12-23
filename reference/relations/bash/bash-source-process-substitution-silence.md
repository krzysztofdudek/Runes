---
id: bash-source-process-substitution-silence
language: bash
category: dynamic
expectation: silence
cites: "Bash Reference Manual 3.5.6, process substitution"
---

## Rule

`<( )` is the output of a command, not a file of the project.

## Files

```bash path=app/a.sh
source <(cat ../lib/x.sh)
```

```bash path=lib/x.sh
```

## Expect

- silence
