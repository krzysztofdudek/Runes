---
id: bash-source-variable-bare-name-silence
language: bash
category: trap
expectation: silence
cites: "omarchy test scripts, a file in a temporary folder"
---

## Rule

A name alone after an unknown start says too little, however many files have it.

## Files

```bash path=app/a.sh
. "$TMP/functions.sh"
```

```bash path=lib/functions.sh
```

## Expect

- silence
- app/a.sh:1 answers absent unfollowed
