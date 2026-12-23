---
id: python-config-root-setuptools-py-modules-edge
language: python
category: import
expectation: edge
cites: "setuptools 84: the files the built wheel and an editable install hold"
---

## Rule

`py-modules` switches automatic discovery off: the module lies in the project's own directory.

## Files

```toml path=svc/pyproject.toml
[project]
name = "shop"
version = "0.1.0"

[build-system]
requires = ["setuptools"]
build-backend = "setuptools.build_meta"

[tool.setuptools]
py-modules = ["helper"]
```

```python path=svc/helper.py owner=shop
V = 1
```

```python path=svc/src/helper.py owner=src
V = 1
```

```python path=app/main.py
import helper
```

## Expect

- app/main.py:1 -> node:shop
- app/main.py:1 answers resolved svc/helper.py

## Why

The guess named the file under `svc/src/`, which setuptools does not install.
