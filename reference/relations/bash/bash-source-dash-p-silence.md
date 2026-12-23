---
id: bash-source-dash-p-silence
language: bash
category: trap
expectation: silence
cites: "Bash Reference Manual 4.1, source -p"
---

## Rule

`source -p` looks the name up in a list of folders, so the path says nothing by itself.

## Files

```bash path=app/a.sh
source -p lib x.sh
```

```bash path=lib/x.sh
```

```bash path=app/x.sh owner=tools
```

## Expect

- silence
- app/a.sh:1 answers absent unfollowed
