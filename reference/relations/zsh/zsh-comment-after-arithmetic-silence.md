---
id: zsh-comment-after-arithmetic-silence
language: zsh
category: dynamic
expectation: silence
cites: "A comment line is no command"
---

## Rule

The words of a comment line are no use, also where the grammar cannot read the file: `(( $+X ))` in front of `then` makes it read the next line as a command.

## Files

```bash path=app/a.zsh
if ! (( $+REPLY )); then
  # ./tools/y.sh is not there.
  REPLY=none
fi
```

```bash path=tools/y.sh
```

## Expect

- silence
