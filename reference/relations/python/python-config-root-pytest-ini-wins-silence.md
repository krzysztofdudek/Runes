---
id: python-config-root-pytest-ini-wins-silence
language: python
category: trap
expectation: silence
cites: "pytest, `pytest.ini` files take precedence over other files, even when empty"
---

## Rule

An empty `pytest.ini` is pytest's configuration, so the `pythonpath` of `pyproject.toml` beside it is not in effect.

## Files

```ini path=pytest.ini
```

```toml path=pyproject.toml
[project]
name = "shop"
version = "0.1.0"

[tool.pytest]
pythonpath = ["srcx"]
```

```python path=srcx/modx.py owner=srcx
V = 1
```

```python path=tests/test_a.py
import modx
```

## Expect

- silence
- tests/test_a.py:1 answers absent outside

## Why

pytest does not find the module here either.
