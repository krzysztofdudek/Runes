---
id: zsh-source-modifier-dir-edge
language: zsh
category: import
expectation: edge
cites: "Zsh manual, Modifiers"
---

## Rule

In zsh `${0:A:h}` is the folder of the script, links followed.

## Files

```zsh path=app/a.zsh
source "${0:A:h}/../lib/x.zsh"
```

```zsh path=lib/x.zsh
```

## Expect

- app/a.zsh:1 -> node:lib
- app/a.zsh:1 answers resolved lib/x.zsh
