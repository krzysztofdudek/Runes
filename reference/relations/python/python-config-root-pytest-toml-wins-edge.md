---
id: python-config-root-pytest-toml-wins-edge
language: python
category: import
expectation: edge
cites: "pytest, configuration file formats: `pytest.toml` takes precedence over every other file, even when empty, and files are never merged"
---

## Rule

pytest reads one configuration file: `pytest.toml` before `pytest.ini`, `pyproject.toml`, `tox.ini` and `setup.cfg`.

## Files

```toml path=pytest.toml
[pytest]
pythonpath = ["srcx"]
```

```toml path=pyproject.toml
[project]
name = "shop"
version = "0.1.0"

[tool.pytest]
pythonpath = ["other"]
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

Reading another file's `pythonpath`, or none, names the wrong file or nothing.
