---
id: python-config-root-setuptools-find-pattern-dotted-edge
language: python
category: edge
expectation: edge
cites: "setuptools 84: the files the built wheel holds"
---

## Rule

The `*` of a `find` pattern also stands for dots, so `*.core` installs `shop.core`.

## Files

```toml path=svc/pyproject.toml
[project]
name = "shop"
version = "0.1.0"

[build-system]
requires = ["setuptools"]
build-backend = "setuptools.build_meta"

[tool.setuptools.packages.find]
include = ["*.core"]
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

```python path=svc/shop/core/__init__.py owner=core
```

```python path=svc/shop/core/data.py owner=core
V = 1
```

```python path=svc/src/shop/core/__init__.py owner=src
```

```python path=svc/src/shop/core/data.py owner=src
V = 1
```

```python path=app/main.py
from shop.core.data import V
```

## Expect

- app/main.py:1 -> node:core
- app/main.py:1 answers resolved svc/shop/core/data.py

## Why

setuptools matches each pattern against the whole dotted name with `fnmatchcase`.
