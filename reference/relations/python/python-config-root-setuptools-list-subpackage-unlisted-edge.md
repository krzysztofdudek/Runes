---
id: python-config-root-setuptools-list-subpackage-unlisted-edge
language: python
category: import
expectation: edge
cites: "setuptools 84: the files the built wheel and an editable install hold"
---

## Rule

A subpackage that lies under a listed package counts as installed, though the list does not name it.

## Files

```toml path=svc/pyproject.toml
[project]
name = "svc"
version = "0.1.0"

[build-system]
requires = ["setuptools"]
build-backend = "setuptools.build_meta"

[tool.setuptools]
packages = ["shop"]
```

```python path=svc/shop/__init__.py owner=shop
```

```python path=svc/shop/sub/__init__.py owner=sub
```

```python path=svc/shop/sub/data.py owner=sub
V = 1
```

```python path=svc/src/shop/__init__.py owner=src
```

```python path=svc/src/shop/sub/__init__.py owner=src
```

```python path=svc/src/shop/sub/data.py owner=src
V = 1
```

```python path=app/main.py
from shop.sub.data import V
```

## Expect

- app/main.py:1 -> node:sub
- app/main.py:1 answers resolved svc/shop/sub/data.py

## Why

A plain wheel leaves `shop.sub` out, but an editable install imports it, and no other file of the repository can be meant.
