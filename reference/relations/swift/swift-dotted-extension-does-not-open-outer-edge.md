---
id: swift-dotted-extension-does-not-open-outer-edge
language: swift
category: trap
expectation: edge
cites: "ASTScopeLookup.cpp; tries 19, 28 of the note"
---

## Rule

In `extension API.V2` a bare `Item` is the one of the module, not `API.Item`: the extension opens `V2` alone.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Item.swift
struct Item {}
```

```swift path=Sources/App/b/API.swift
enum API { struct Item {}; enum V2 {} }
```

```swift path=Sources/App/c/V2.swift
extension API.V2 {
  static func f(_ i: Item) {}
}
```

## Expect

- Sources/App/c/V2.swift:1 -> node:b
- Sources/App/c/V2.swift:2 -> node:a
