---
id: python-config-root-poetry-packages-to-silence
language: python
category: trap
expectation: silence
cites: "Poetry, `packages`: `to` installs the package under another directory of the distribution"
---

## Rule

A `packages` element with `to` installs the code under another name, which no root can express. The setting is not followed, so `src/` is not guessed in its place.

## Files

```toml path=pyproject.toml
[tool.poetry]
name = "shop"
version = "0.1.0"
packages = [{ include = "shop", from = "lib", to = "vendored" }]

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

- silence
- tests/test_data.py:1 answers absent unfollowed

## Why

The guess named `src/shop/data.py`, which the project does not install.
