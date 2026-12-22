---
id: python-config-root-poetry-packages-table-edge
language: python
category: import
expectation: edge
cites: "Poetry, `packages`: each `[[tool.poetry.packages]]` table names a package with `include` and the directory it is in with `from`"
---

## Rule

`[[tool.poetry.packages]]` is the array `packages = [{ … }]` written as tables.

## Files

```toml path=pyproject.toml
[tool.poetry]
name = "shop"
version = "0.1.0"

[[tool.poetry.packages]]
include = "shop"
from = "lib"

[build-system]
requires = ["poetry-core"]
build-backend = "poetry.core.masonry.api"
```

```python path=lib/shop/__init__.py owner=lib
```

```python path=lib/shop/data.py owner=lib
V = 1
```

```python path=src/shop/__init__.py owner=src
```

```python path=src/shop/data.py owner=src
V = 1
```

```python path=tests/test_data.py
from shop.data import V
```

## Expect

- tests/test_data.py:1 -> node:lib
- tests/test_data.py:1 answers resolved lib/shop/data.py

## Why

Passed over, it left `src/` to be guessed.
