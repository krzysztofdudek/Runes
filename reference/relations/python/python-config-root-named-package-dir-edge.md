---
id: python-config-root-named-package-dir-edge
language: python
category: import
expectation: edge
cites: "setuptools, Package Discovery: `package-dir` maps a package to the directory holding it"
---

## Rule

`package-dir = { "shop" = "lib/shop" }` puts the package `shop` in a directory of its own path below `lib/`, so `lib/` holds it as a root does.

## Files

```toml path=pyproject.toml
[project]
name = "shop"
version = "0.1.0"

[tool.setuptools]
packages = ["shop"]
package-dir = { "shop" = "lib/shop" }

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

Passed over, it left `src/` to be guessed.
