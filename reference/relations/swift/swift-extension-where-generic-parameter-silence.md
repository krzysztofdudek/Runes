---
id: swift-extension-where-generic-parameter-silence
language: swift
category: trap
expectation: silence
cites: "ASTScopeLookup.cpp, lookInMyGenericParameters; try 57 of the note"
---

## Rule

The `where` of an extension sees the type parameters of the extended type.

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
extension Box where Item == Int { func f() {} }
```

## Expect

- silence
