---
id: bash-dot-relative-one-place-of-many-files-silence
language: bash
category: trap
expectation: silence
cites: "the decision on the order of the search: a path with a folder does not prefer the file beside the script"
---

## Rule

Two files of the project end in `lib/x.sh`; that one of them lies beside the script picks nothing.

## Files

```bash path=app/a.sh
. ./lib/x.sh
```

```bash path=app/lib/x.sh owner=lib
```

```bash path=two/lib/x.sh owner=two
```

## Expect

- silence
- app/a.sh:1 answers ambiguous app/lib/x.sh, two/lib/x.sh
