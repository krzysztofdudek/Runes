---
id: bash-shellcheck-directive-applies-to-next-command-only-silence
language: bash
category: trap
expectation: silence
cites: "ShellCheck manual, Directives: a directive applies to the next command"
---

## Rule

A directive above another command says nothing about the `source` after it.

## Files

```bash path=app/a.sh
set -e
# shellcheck source=lib/x.sh
echo a
. "$X/y.sh"
```

```bash path=lib/x.sh
```

## Expect

- silence
- app/a.sh:4 answers absent unfollowed
