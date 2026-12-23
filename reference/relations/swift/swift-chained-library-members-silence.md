---
id: swift-chained-library-members-silence
language: swift
category: builtin
expectation: silence
cites: "The Swift Programming Language, Expressions, Explicit Member Expression"
---

## Rule

A chain of members of library values names no type of the repository, whatever its methods are called.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Order.swift
struct Order { func sorted() {}; func filter(_ a: Int) {} }
```

```swift path=Sources/App/b/Use.swift
let a = [1, 2].map { $0 + 1 }.filter { $0 > 1 }.sorted()
```

## Expect

- silence
