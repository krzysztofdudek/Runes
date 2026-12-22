---
id: python-config-root-package-dir-renamed-silence
language: python
category: trap
expectation: silence
cites: "setuptools, Package Discovery: `package-dir` maps a package to any directory"
---

## Rule

A package mapped to a directory of another name is not followed, and the project's own directory is not guessed: the `shop/` there is not what gets installed.

## Files

```toml path=pyproject.toml
[project]
name = "shop"
version = "0.1.0"

[tool.setuptools]
package-dir = { "shop" = "lib/impl" }

[build-system]
requires = ["setuptools"]
build-backend = "setuptools.build_meta"
```

```python path=lib/impl/__init__.py owner=impl
```

```python path=lib/impl/data.py owner=impl
V = 1
```

```python path=shop/__init__.py owner=shop
```

```python path=shop/data.py owner=shop
V = 1
```

```python path=tests/test_data.py
from shop.data import V
```

## Expect

- silence
- tests/test_data.py:1 answers absent unfollowed

## Why

The guess named `shop/data.py`.
