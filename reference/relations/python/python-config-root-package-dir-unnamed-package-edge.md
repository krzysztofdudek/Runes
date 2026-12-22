---
id: python-config-root-package-dir-unnamed-package-edge
language: python
category: import
expectation: edge
cites: "setuptools, Package Discovery: `package-dir` maps a package to the directory holding it; a package without an entry lies in the project directory"
---

## Rule

`packages` lists `tools`, which `package-dir` does not map, so it lies in the directory of the project.

## Files

```toml path=svc/pyproject.toml
[project]
name = "svc"
version = "0.1.0"

[tool.setuptools]
packages = ["shop", "tools"]
package-dir = { "shop" = "lib/shop" }

[build-system]
requires = ["setuptools"]
build-backend = "setuptools.build_meta"
```

```python path=svc/lib/shop/__init__.py owner=lib
```

```python path=svc/lib/shop/data.py owner=lib
V = 1
```

```python path=svc/tools/__init__.py owner=tools
```

```python path=svc/tools/data.py owner=tools
V = 1
```

```toml path=other/pyproject.toml
[project]
name = "other"
version = "0.1.0"
```

```python path=other/tests/test_a.py
from tools.data import V
```

## Expect

- other/tests/test_a.py:1 -> node:tools
- other/tests/test_a.py:1 answers resolved svc/tools/data.py

## Why

`svc/lib/` as the only root lost the edge that the guess of the project directory gave.
