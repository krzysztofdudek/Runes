---
id: python-config-root-setuptools-packages-subpackage-edge
language: python
category: import
expectation: edge
cites: "setuptools 84: the files the built wheel and an editable install hold"
---

## Rule

A list that names a package and its subpackage takes both from the project's own directory.

## Files

```toml path=svc/pyproject.toml
[project]
name = "shop"
version = "0.1.0"

[build-system]
requires = ["setuptools"]
build-backend = "setuptools.build_meta"

[tool.setuptools]
packages = ["shop", "shop.sub"]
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

```python path=svc/shop/sub/__init__.py owner=shop
```

```python path=svc/shop/sub/data.py owner=shop
V = 1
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

- app/main.py:1 -> node:shop
- app/main.py:1 answers resolved svc/shop/sub/data.py

## Why

The guess named the file under `svc/src/`, which setuptools does not install.
