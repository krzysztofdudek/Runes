---
id: bash-source-in-comment-string-heredoc-silence
language: bash
category: trap
expectation: silence
cites: "POSIX.1-2024 Shell Command Language 2.7.4, here-document"
---

## Rule

A comment, a string and a here-document with a quoted mark are text.

## Files

```bash path=app/a.sh
# . "${0%/*}/../lib/x.sh"
echo '. "${0%/*}/../lib/x.sh"'
cat <<'E'
. "${0%/*}/../lib/x.sh"
E
```

```bash path=lib/x.sh
```

## Expect

- silence
