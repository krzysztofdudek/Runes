---
id: python-config-root-package-dir-renamed-beside-empty-silence
language: python
category: import
expectation: silence
cites: "setuptools, Package Discovery: `package-dir` maps a package to the directory holding it, and the empty name maps all the others"
---

## Rule

`package-dir` gives every package a root and builds `shop` from a directory of another name, which no root expresses. A `shop` below the root is not the one the project installs.

## Files

```toml path=svc/pyproject.toml
[project]
name = "svc"
version = "0.1.0"

[tool.setuptools]
packages = ["shop", "extra"]
package-dir = { "" = "lib", "shop" = "vendor/impl" }

[build-system]
requires = ["setuptools"]
build-backend = "setuptools.build_meta"
```

```python path=svc/lib/extra/__init__.py owner=extra
```

```python path=svc/lib/extra/data.py owner=extra
V = 1
```

```python path=svc/lib/shop/__init__.py owner=lib
```

```python path=svc/lib/shop/data.py owner=lib
V = 1
```

```python path=svc/vendor/impl/__init__.py owner=vendor
```

```python path=svc/vendor/impl/data.py owner=vendor
V = 1
```

```toml path=other/pyproject.toml
[project]
name = "other"
version = "0.1.0"
```

```python path=other/tests/test_a.py
from shop.data import V
```

## Expect

- silence
- other/tests/test_a.py:1 answers absent unfollowed

## Why

The entry for `shop` was passed over, and `svc/lib/shop/` answered.
