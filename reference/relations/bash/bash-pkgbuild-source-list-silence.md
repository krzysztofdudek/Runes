---
id: bash-pkgbuild-source-list-silence
language: bash
category: trap
expectation: silence
cites: "PKGBUILD(5), source"
---

## Rule

`source=()` lists patches and data of the package, not code it depends on.

## Files

```bash path=app/PKGBUILD
source=(x.patch.sh "y::https://h/y")
```

```bash path=app/x.patch.sh owner=lib
```

## Expect

- silence
