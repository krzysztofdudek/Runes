---
id: python-config-root-setuptools-find-exclude-subpackage-silence
language: python
category: trap
expectation: silence
cites: "setuptools 84: the files the built wheel and an editable install hold"
---

## Rule

A subpackage that `exclude` names is not installed, though it lies under an installed package.

## Files

```toml path=svc/pyproject.toml
[project]
name = "svc"
version = "0.1.0"

[build-system]
requires = ["setuptools"]
build-backend = "setuptools.build_meta"

[tool.setuptools.packages.find]
include = ["shop*"]
exclude = ["shop.sub*"]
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

- silence
- app/main.py:1 answers absent unfollowed

## Why

The project says that `shop.sub` is not part of what it ships.
