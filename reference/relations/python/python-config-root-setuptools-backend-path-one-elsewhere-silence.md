---
id: python-config-root-setuptools-backend-path-one-elsewhere-silence
language: python
category: trap
expectation: silence
cites: "setuptools 84: the files the built wheel holds"
---

## Rule

With a backend in the project's own tree, nothing says what is installed: the project's names bind no file elsewhere in the repository.

## Files

```toml path=svc/pyproject.toml
[project]
name = "shop"
version = "0.1.0"

[build-system]
requires = ["setuptools"]
build-backend = "backend"
backend-path = ["_build"]

[tool.setuptools]
packages = ["shop"]
```

```python path=svc/_build/backend.py owner=build
from setuptools.build_meta import *
```

```python path=svc/shop/__init__.py owner=shop
```

```python path=svc/shop/data.py owner=shop
V = 1
```

```python path=svc/src/other.py owner=src
V = 1
```

```python path=app/main.py
from shop.data import V
```

## Expect

- silence
- app/main.py:1 answers absent unfollowed

## Why

The file of the backend may install any part of the project, or nothing.
