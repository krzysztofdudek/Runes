---
id: swift-if-false-branch-silence
language: swift
category: trap
expectation: silence
cites: "The Swift Programming Language, Statements, Conditional Compilation Block; try 09 of the note"
---

## Rule

A branch of `#if false` is never compiled.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Order.swift
struct Order {}
```

```swift path=Sources/App/b/Use.swift
#if false
let a = Order()
#endif
```

## Expect

- silence
