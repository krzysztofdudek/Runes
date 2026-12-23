---
id: python-config-root-setuptools-find-include-subpackage-edge
language: python
category: import
expectation: edge
cites: "setuptools 84: the files the built wheel and an editable install hold"
---

## Rule

A package that `include` finds brings what lies under it, though the pattern matches the top-level name alone.

## Files

```toml path=svc/pyproject.toml
[project]
name = "svc"
version = "0.1.0"

[build-system]
requires = ["setuptools"]
build-backend = "setuptools.build_meta"

[tool.setuptools.packages.find]
include = ["shop"]
```

```python path=svc/shop/__init__.py owner=shop
```

```python path=svc/shop/sub/__init__.py owner=sub
```

```python path=svc/shop/sub/data.py owner=sub
V = 1
```

```python path=app/main.py
from shop.sub.data import V
```

## Expect

- app/main.py:1 -> node:sub
- app/main.py:1 answers resolved svc/shop/sub/data.py

## Why

`shop` does not match `shop.sub`, so a plain wheel leaves it out, but an editable install imports it.
