---
id: python-config-root-setup-cfg-package-dir-renamed-silence
language: python
category: trap
expectation: silence
cites: "setuptools, Configuring setuptools using setup.cfg files: `[options] package_dir`"
---

## Rule

The same in `setup.cfg`.

## Files

```ini path=setup.cfg
[options]
package_dir =
    shop = lib/impl
```

```python path=lib/impl/__init__.py owner=impl
```

```python path=lib/impl/data.py owner=impl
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

The guess named `src/shop/data.py`.
