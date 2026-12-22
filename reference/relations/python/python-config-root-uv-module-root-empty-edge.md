---
id: python-config-root-uv-module-root-empty-edge
language: python
category: import
expectation: edge
cites: "uv, The uv build backend: `module-root` is the directory holding the module, `src` by default and `\"\"` for the project root"
---

## Rule

`module-root = ""` puts the module in the project's own directory, also beside a `src/` that holds something else (the sources of a Rust extension, here).

## Files

```toml path=shop/pyproject.toml
[project]
name = "shop"
version = "0.1.0"

[build-system]
requires = ["uv_build"]
build-backend = "uv_build"

[tool.uv.build-backend]
module-root = ""
```

```python path=shop/shop/__init__.py owner=shop
```

```python path=shop/shop/data.py owner=shop
V = 1
```

```rust path=shop/src/lib.rs
pub fn f() {}
```

```toml path=app/pyproject.toml
[project]
name = "app"
version = "0.1.0"
```

```python path=app/run.py
from shop.data import V
```

## Expect

- app/run.py:1 -> node:shop
- app/run.py:1 answers resolved shop/shop/data.py

## Why

With `src/` guessed, the import from another project of the repository was answered outside.
