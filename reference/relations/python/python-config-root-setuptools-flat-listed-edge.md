---
id: python-config-root-setuptools-flat-listed-edge
language: python
category: import
expectation: edge
cites: "setuptools 84: the files the built wheel and an editable install hold"
---

## Rule

Without a `src/`, what the list names is installed and another project imports it.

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

```python path=svc/shop/__init__.py owner=shop
```

```python path=svc/shop/data.py owner=shop
V = 1
```

```python path=app/main.py
from shop.data import V
```

## Expect

- app/main.py:1 -> node:shop
- app/main.py:1 answers resolved svc/shop/data.py

## Why

Setuptools puts `shop/` in the wheel.
