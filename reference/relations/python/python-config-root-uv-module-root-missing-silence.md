---
id: python-config-root-uv-module-root-missing-silence
language: python
category: trap
expectation: silence
cites: "uv, The uv build backend: `module-root` is the directory holding the module, `src` by default and `\"\"` for the project root"
---

## Rule

A `module-root` that is no directory of the repository names the root all the same: uv fails to build there, and `src/` is not guessed in its place.

## Files

```toml path=pyproject.toml
[project]
name = "shop"
version = "0.1.0"

[build-system]
requires = ["uv_build"]
build-backend = "uv_build"

[tool.uv.build-backend]
module-root = "gone"
```

```python path=src/shop/__init__.py owner=src
```

```python path=src/shop/data.py owner=src
V = 1
```

```python path=scripts/run.py
from shop.data import V
```

## Expect

- silence
- scripts/run.py:1 answers absent unfollowed

## Why

A guess beside a written setting names a file the project does not install.
