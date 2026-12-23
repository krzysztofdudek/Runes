---
id: swift-associated-type-in-protocol-extension-silence
language: swift
category: trap
expectation: silence
cites: "try 58 of the note"
---

## Rule

In a protocol, its extension and a protocol that inherits it, the associated type comes before a type of the module.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Item.swift
struct Item {}
```

```swift path=Sources/App/b/Store.swift
protocol Store { associatedtype Item }
extension Store { func h(_ i: Item) {} }
protocol Big: Store { func g(_ i: Item) }
```

## Expect

- silence
