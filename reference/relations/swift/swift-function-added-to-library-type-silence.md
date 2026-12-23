---
id: swift-function-added-to-library-type-silence
language: swift
category: trap
expectation: silence
cites: "The Swift Programming Language, Expressions, Function Call Expression; swift-nio, FileDescriptor.open"
---

## Rule

The library may have a function of the same name, and the compiler picks by the types of the arguments, so a function an extension adds gives no edge.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Max.swift
extension Int { static func random(_ a: String) -> Int { 1 } }
```

```swift path=Sources/App/b/Use.swift
let r = Int.random(in: 1...2)
```

## Expect

- silence
- Sources/App/b/Use.swift:1 answers absent outside
