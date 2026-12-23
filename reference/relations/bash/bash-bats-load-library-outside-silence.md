---
id: bash-bats-load-library-outside-silence
language: bash
category: builtin
expectation: silence
cites: "bats-core documentation, bats_load_library and BATS_LIB_PATH"
---

## Rule

A library is looked up in the folders of `BATS_LIB_PATH`: it is no use.

## Files

```bash path=app/a.bats
bats_load_library x
```

```bash path=app/x/load.bash owner=lib
```

## Expect

- silence
