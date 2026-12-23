---
id: bash-source-command-output-silence
language: bash
category: dynamic
expectation: silence
cites: "Homebrew, brew --prefix names a folder of the machine"
---

## Rule

What another program prints is nothing to go by.

## Files

```bash path=app/a.sh
. "$(brew --prefix)/lib/x.sh"
```

```bash path=lib/x.sh
```

## Expect

- silence
- app/a.sh:1 answers absent unfollowed
