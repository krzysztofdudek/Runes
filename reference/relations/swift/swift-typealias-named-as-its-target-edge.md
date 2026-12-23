---
id: swift-typealias-named-as-its-target-edge
language: swift
category: trap
expectation: edge
cites: "TypeCheckNameLookup.cpp, Lookups rooted at a typealias"
---

## Rule

An alias in a type has the name of its target; the search for the target passes over the alias itself and reaches the type of the module.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Order.swift
struct Order { struct Line {} }
```

```swift path=Sources/App/b/Shop.swift
struct Shop { typealias Order = App.Order }
```

```swift path=Sources/App/c/Use.swift
let l: Shop.Order.Line? = nil
```

## Expect

- Sources/App/b/Shop.swift:1 -> node:a
- Sources/App/c/Use.swift:1 -> node:b
- Sources/App/c/Use.swift:1 -> node:a
