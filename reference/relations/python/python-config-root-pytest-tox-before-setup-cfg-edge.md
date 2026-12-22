---
id: python-config-root-pytest-tox-before-setup-cfg-edge
language: python
category: import
expectation: edge
cites: "pytest, configuration file formats: `tox.ini` with `[pytest]` comes before `setup.cfg` with `[tool:pytest]`"
---

## Rule

`tox.ini` is read before `setup.cfg`, and its value may continue on indented lines.

## Files

```ini path=tox.ini
[tox]
envlist = py

[pytest]
# where the helpers live
pythonpath =
    srcx
```

```ini path=setup.cfg
[tool:pytest]
pythonpath = other
```

```python path=srcx/modx.py owner=srcx
V = 1
```

```python path=other/modx.py owner=other
V = 1
```

```python path=tests/test_a.py
import modx
```

## Expect

- tests/test_a.py:1 -> node:srcx
- tests/test_a.py:1 answers resolved srcx/modx.py

## Why

The order is pytest's own.
