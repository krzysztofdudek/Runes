---
id: swift-member-through-value-silence
language: swift
category: dynamic
expectation: silence
cites: "The Swift Programming Language, Expressions, Explicit Member Expression"
---

## Rule

A member reached through a value needs the type of the value, which only inference knows. The types the files do name are still edges.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Order.swift
struct Order { let id = 1 }
```

```swift path=Sources/App/b/Total.swift
extension Order { var total: Int { 1 } }
```

```swift path=Sources/App/c/Use.swift
func f(_ all: [Order]) -> Int { all[0].total }
```

## Expect

- Sources/App/b/Total.swift:1 -> node:a
- Sources/App/c/Use.swift:1 -> node:a
