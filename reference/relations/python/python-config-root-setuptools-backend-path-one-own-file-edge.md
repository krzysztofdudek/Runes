---
id: python-config-root-setuptools-backend-path-one-own-file-edge
language: python
category: edge
expectation: edge
cites: "setuptools 84: the files the built wheel holds"
---

## Rule

With a backend in the project's own tree, a name only one of the two directories holds is followed from the project's own files.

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

```python path=svc/src/shop/__init__.py owner=src
```

```python path=svc/src/shop/data.py owner=src
V = 1
```

```python path=svc/tests/test_shop.py
from shop.data import V
```

## Expect

- svc/tests/test_shop.py:1 -> node:src
- svc/tests/test_shop.py:1 answers resolved svc/src/shop/data.py

## Why

No other file of the project has the name.
