---
id: bash-source-in-bats-block-edge
language: bash
category: nested
expectation: edge
cites: "bats-core documentation, BATS_TEST_DIRNAME"
---

## Rule

`$BATS_TEST_DIRNAME` in a `.bats` file is the folder of that file.

## Files

```bash path=app/a.bats
@test "x" {
  source "$BATS_TEST_DIRNAME/../lib/x.sh"
}
```

```bash path=lib/x.sh
```

## Expect

- app/a.bats:2 -> node:lib
- app/a.bats:2 answers resolved lib/x.sh
