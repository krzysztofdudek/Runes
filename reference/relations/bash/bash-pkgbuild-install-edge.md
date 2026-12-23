---
id: bash-pkgbuild-install-edge
language: bash
category: import
expectation: edge
cites: "PKGBUILD(5), install"
---

## Rule

`install=` names the script of the package, beside the `PKGBUILD`.

## Files

```bash path=app/PKGBUILD
install=x.install
```

```asset path=app/x.install owner=lib
```

## Expect

- app/PKGBUILD:1 -> node:lib
- app/PKGBUILD:1 answers resolved app/x.install
