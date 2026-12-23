---
id: python-config-root-setuptools-flat-module-left-out-silence
language: python
category: trap
expectation: silence
cites: "setuptools 84: the files the built wheel and an editable install hold"
---

## Rule

`find` finds packages alone: a module beside them, which no `py-modules` lists, is not installed.

## Files

```toml path=svc/pyproject.toml
[project]
name = "shop"
version = "0.1.0"

[build-system]
requires = ["setuptools"]
build-backend = "setuptools.build_meta"

[tool.setuptools.packages.find]
include = ["shop*"]
```

```python path=svc/shop/__init__.py owner=shop
```

```python path=svc/shop/data.py owner=shop
V = 1
```

```python path=svc/config.py owner=settings
V = 1
```

```python path=app/main.py
from config import V
```

## Expect

- silence
- app/main.py:1 answers absent unfollowed

## Why

The wheel holds `shop/` and no `config.py`.
