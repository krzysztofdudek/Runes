---
id: bash-shellcheck-source-dev-null-silence
language: bash
category: import
expectation: silence
cites: "ShellCheck manual, Directives, source=/dev/null"
---

## Rule

`/dev/null` names nothing, and a name alone after an unknown start is not followed.

## Files

```bash path=app/a.sh
# shellcheck source=/dev/null
. "$X/x.sh"
```

```bash path=lib/x.sh
```

## Expect

- silence
- app/a.sh:2 answers absent unfollowed
