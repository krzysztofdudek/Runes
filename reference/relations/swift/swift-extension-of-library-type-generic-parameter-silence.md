---
id: swift-extension-of-library-type-generic-parameter-silence
language: swift
category: trap
expectation: silence
cites: "ASTScopeLookup.cpp; try 57 of the note"
---

## Rule

An extension of a type or protocol of a library brings in its parameters and associated types, which the repository does not show.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Element.swift
struct Element {}
```

```swift path=Sources/App/b/Ext.swift
extension Array { func f(_ e: Element) {} }
extension Collection { func g(_ e: Element) {} }
extension Sequence where Element == Int { func h() {} }
```

## Expect

- silence
- Sources/App/b/Ext.swift:1 answers absent outside
- Sources/App/b/Ext.swift:2 answers absent outside
- Sources/App/b/Ext.swift:3 answers absent outside
