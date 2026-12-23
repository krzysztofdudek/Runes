---
id: bash-source-variable-assigned-twice-two-files-silence
language: bash
category: trap
expectation: silence
cites: "the design of shell scripts 2026-12-22, the partner of a variable with two values"
---

## Rule

The value of `D` is unknown and two files of the project end in `lib/x.sh`, so nobody can tell.

## Files

```bash path=app/a.sh
D=$(dirname "$0")
[ -n "$X" ] && D=/opt
. "$D/../lib/x.sh"
```

```bash path=lib/x.sh
```

```bash path=two/lib/x.sh owner=two
```

## Expect

- silence
- app/a.sh:3 answers ambiguous lib/x.sh, two/lib/x.sh
