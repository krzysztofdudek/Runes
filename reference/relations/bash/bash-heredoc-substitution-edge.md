---
id: bash-heredoc-substitution-edge
language: bash
category: nested
expectation: edge
cites: "POSIX.1-2024 Shell Command Language 2.7.4, expansion in a here-document"
---

## Rule

In a here-document whose mark has no quotes `$( )` runs.

## Files

```bash path=app/a.sh
cat <<E
$(. "${0%/*}/../lib/x.sh"; f)
E
```

```bash path=lib/x.sh
```

## Expect

- app/a.sh:2 -> node:lib
- app/a.sh:2 answers resolved lib/x.sh
