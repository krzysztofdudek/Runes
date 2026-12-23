---
id: swift-library-extension-nested-type-bare-name-edge
language: swift
category: nested
expectation: edge
cites: "try 58 of the note"
---

## Rule

A type added to a type of a library is found without a dot in another extension of it, before a type of the module.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Page.swift
struct Page {}
```

```swift path=Sources/App/b/ArrayPage.swift
extension Array { struct Page {} }
```

```swift path=Sources/App/c/Use.swift
extension Array { func f(_ p: Page) {} }
```

## Expect

- Sources/App/c/Use.swift:1 -> node:b
