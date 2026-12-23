---
id: swift-local-type-shadows-silence
language: swift
category: trap
expectation: silence
cites: "try 21 of the note"
---

## Rule

A type declared in a function hides a type of the module in that function.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Row.swift
struct Row {}
```

```swift path=Sources/App/b/Local.swift
func f() { struct Row {}; _ = Row() }
```

## Expect

- silence
