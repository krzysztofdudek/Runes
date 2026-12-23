---
id: python-config-root-setuptools-backend-path-both-silence
language: python
category: trap
expectation: silence
cites: "setuptools 84: the files the built wheel holds"
---

## Rule

A backend in the project's own tree is not read, so nobody knows whether it takes the settings of setuptools: a name both directories hold binds no file.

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

```python path=svc/src/shop/__init__.py owner=src
```

```python path=svc/src/shop/data.py owner=src
V = 1
```

```python path=app/main.py
from shop.data import V
```

```python path=svc/run.py
from shop.data import V
```

## Expect

- silence
- app/main.py:1 answers absent unfollowed
- svc/run.py:1 answers absent unfollowed

## Why

setuptools behind such a backend takes `svc/shop/`; another tool may take `svc/src/shop/`.
