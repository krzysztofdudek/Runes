---
id: python-config-root-setuptools-empty-packages-silence
language: python
category: trap
expectation: silence
cites: "setuptools 84: the files the built wheel and an editable install hold"
---

## Rule

An empty `packages` list installs nothing, and an editable install finds nothing: the use binds no file.

## Files

```toml path=svc/pyproject.toml
[project]
name = "shop"
version = "0.1.0"

[build-system]
requires = ["setuptools"]
build-backend = "setuptools.build_meta"

[tool.setuptools]
packages = []
```

```python path=svc/shop/__init__.py owner=shop
```

```python path=svc/shop/data.py owner=shop
V = 1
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

The guess named `svc/src/shop/data.py`, a file setuptools does not install.
