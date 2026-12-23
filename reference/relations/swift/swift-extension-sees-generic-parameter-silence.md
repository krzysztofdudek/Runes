---
id: swift-extension-sees-generic-parameter-silence
language: swift
category: trap
expectation: silence
cites: "try 48 of the note"
---

## Rule

An extension sees the type parameters of the type it extends, declared in another file or not.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Item.swift
struct Item {}
```

```swift path=Sources/App/b/Box.swift
struct Box<Item> { var i: Item }
extension Box { func f() -> Item { i } }
```

## Expect

- silence
