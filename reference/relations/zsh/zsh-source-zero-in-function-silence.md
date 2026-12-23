---
id: zsh-source-zero-in-function-silence
language: zsh
category: trap
expectation: silence
cites: "Zsh manual, FUNCTION_ARGZERO"
---

## Rule

Inside a function of zsh `$0` is the name of the function, not the path of the script.

## Files

```zsh path=app/a.zsh
f() { source "${0:h}/x.zsh"; }
```

```zsh path=app/x.zsh owner=lib
```

## Expect

- silence
- app/a.zsh:1 answers absent unfollowed
