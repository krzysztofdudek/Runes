---
id: python-config-root-setuptools-py-modules-left-out-silence
language: python
category: trap
expectation: silence
cites: "setuptools 84: the files the built wheel holds"
---

## Rule

A `py-modules` list installs those modules alone: a package beside them binds nothing elsewhere.

## Files

```toml path=svc/pyproject.toml
[project]
name = "shop"
version = "0.1.0"

[build-system]
requires = ["setuptools"]
build-backend = "setuptools.build_meta"

[tool.setuptools]
py-modules = ["tool"]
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

```python path=svc/tool.py owner=shop
V = 1
```

```python path=app/main.py
from shop.data import V
```

## Expect

- silence
- app/main.py:1 answers absent unfollowed

## Why

setuptools builds a wheel with `tool.py` alone.
