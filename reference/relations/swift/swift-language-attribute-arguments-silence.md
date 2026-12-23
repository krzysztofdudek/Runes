---
id: swift-language-attribute-arguments-silence
language: swift
category: trap
expectation: silence
cites: "The Swift Programming Language, Attributes, available; UnderscoredAttributes.md; try 59 of the note"
---

## Rule

The arguments of the language's own attributes are no uses: the group of `@_spi`, the system of `@available`.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Names.swift
struct Testing {}
struct macOS {}
```

```swift path=Sources/App/b/Use.swift
@_spi(Testing) @available(iOS 17, macOS 14, *) public func f() {}
```

## Expect

- silence
