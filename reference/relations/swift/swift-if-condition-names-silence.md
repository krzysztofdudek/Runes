---
id: swift-if-condition-names-silence
language: swift
category: trap
expectation: silence
cites: "The Swift Programming Language, Statements, Conditional Compilation Block; swift-nio"
---

## Rule

The words of a condition of `#if` name a system or a module to ask about, not a type.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Linux.swift
enum Linux { static let page = 4096 }
```

```swift path=Sources/App/b/Use.swift
#if os(Linux) || canImport(Linux)
let a = 1
#endif
```

## Expect

- silence
