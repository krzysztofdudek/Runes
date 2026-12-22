---
id: python-config-root-uv-module-root-over-src-edge
language: python
category: import
expectation: edge
cites: "uv, The uv build backend: `module-root` is the directory holding the module, `src` by default and `\"\"` for the project root"
---

## Rule

`[tool.uv.build-backend] module-root = "lib"` puts the module in `lib/`, so the installed project has `lib/` on `sys.path`. It stands in place of the guessed `src/`, whatever `src/` holds.

## Files

```toml path=pyproject.toml
[project]
name = "shop"
version = "0.1.0"

[build-system]
requires = ["uv_build"]
build-backend = "uv_build"

[tool.uv.build-backend]
module-root = "lib"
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

```python path=scripts/run.py
from shop.data import V
```

## Expect

- scripts/run.py:1 -> node:lib
- scripts/run.py:1 answers resolved lib/shop/data.py

## Why

The reader did not read the setting, guessed `src/` and named `src/shop/data.py`, a file uv does not install.
