---
id: swift-value-shadows-type-in-expression-silence
language: swift
category: trap
expectation: silence
cites: "try 14 of the note"
---

## Rule

In an expression a parameter hides a type of the same name.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Owner.swift
struct Owner { static let count = 1 }
```

```swift path=Sources/App/b/Use.swift
func f(Owner: String) -> Int { Owner.count }
```

## Expect

- silence
