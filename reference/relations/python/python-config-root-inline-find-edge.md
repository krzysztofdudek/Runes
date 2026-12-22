---
id: python-config-root-inline-find-edge
language: python
category: import
expectation: edge
cites: "setuptools, Configuring setuptools using pyproject.toml files: `[tool.setuptools.packages.find] where` lists the directories the packages are found in"
---

## Rule

`find = { where = ["lib"] }` under `[tool.setuptools.packages]` is the same setting as the table `[tool.setuptools.packages.find]`, as TOML reads both.

## Files

```toml path=pyproject.toml
[project]
name = "shop"
version = "0.1.0"

[tool.setuptools.packages]
find = { where = ["lib"] }

[build-system]
requires = ["setuptools"]
build-backend = "setuptools.build_meta"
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

Passed over, it left `src/` to be guessed, and the import named `src/shop/data.py`.
