---
id: swift-nested-type-before-top-level-edge
language: swift
category: nested
expectation: edge
cites: "UnqualifiedLookup.cpp; try 07 of the note"
---

## Rule

In the body of a type a bare name is its nested type first, wherever an extension declares it.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Item.swift
struct Item {}
```

```swift path=Sources/App/b/BoxItem.swift
extension Box { struct Item {} }
```

```swift path=Sources/App/c/Box.swift
struct Box { func f(_ i: Item) {} }
```

## Expect

- Sources/App/c/Box.swift:1 -> node:b
- Sources/App/b/BoxItem.swift:1 -> node:c
