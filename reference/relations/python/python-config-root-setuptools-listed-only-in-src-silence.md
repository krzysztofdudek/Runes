---
id: python-config-root-setuptools-listed-only-in-src-silence
language: python
category: trap
expectation: silence
cites: "setuptools 84: the files the built wheel and an editable install hold"
---

## Rule

A listed package that the project's own directory does not hold, with no `package-dir`, is one setuptools cannot build: nothing under `src/` is named.

## Files

```toml path=svc/pyproject.toml
[project]
name = "shop"
version = "0.1.0"

[build-system]
requires = ["setuptools"]
build-backend = "setuptools.build_meta"

[tool.setuptools]
packages = ["shop"]
```

```python path=svc/src/shop/__init__.py owner=src
```

```python path=svc/src/shop/data.py owner=src
V = 1
```

```python path=app/main.py
from shop.data import V
```

## Expect

- silence
- app/main.py:1 answers absent unfollowed

## Why

The guess named `svc/src/shop/data.py`; setuptools stops with `package directory 'shop' does not exist`.
