---
id: zsh-autoload-silence
language: zsh
category: dynamic
expectation: silence
cites: "Zsh manual, Autoloading Functions"
---

## Rule

`autoload` names a function that `fpath` is searched for: it is no use.

## Files

```zsh path=app/a.zsh
fpath+=(../lib)
autoload -Uz x
```

```asset path=lib/x owner=lib
```

## Expect

- silence
