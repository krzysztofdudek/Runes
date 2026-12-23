---
id: swift-enum-case-shadows-type-silence
language: swift
category: trap
expectation: silence
cites: "try 54 of the note"
---

## Rule

Inside an `enum` a case hides a type of the same name in an expression.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Text.swift
struct Text { static let a = 1 }
```

```swift path=Sources/App/b/Part.swift
enum Part { case Text
  static func f() -> Part { Text } }
```

## Expect

- silence
