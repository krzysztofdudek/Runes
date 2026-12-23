---
id: bash-bats-cd-stays-in-its-test-edge
language: bash
category: nested
expectation: edge
cites: "review of the design of shell scripts 2026-12-22; bats-core, each test in its own process"
---

## Rule

A `cd` inside one test of bats is gone after it.

## Files

```bash path=app/a.bats
@test "a" {
  cd ..
}
@test "b" {
  run ./y.sh
}
```

```bash path=app/y.sh owner=lib
```

## Expect

- app/a.bats:5 -> node:lib
- app/a.bats:5 answers resolved app/y.sh
