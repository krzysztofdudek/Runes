---
id: swift-supertype-with-such-name-silence
language: swift
category: trap
expectation: silence
cites: "swiftc 6.4.4; developer.apple.com, SwiftUI UIViewRepresentable"
---

## Rule

A protocol of a library that brings a type of the name may hide the repository's type, and so may a protocol nobody here knows.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Names.swift
struct Element {}
struct Coordinator {}
```

```swift path=Sources/App/b/Use.swift
import SwiftUI
struct Seq: Equatable, Sequence {
  var e: Element?
}
struct Host: UIViewRepresentable {
  var c: Coordinator?
}
struct Other: Drawable {
  var e: Element?
}
```

## Expect

- silence
- Sources/App/b/Use.swift:3 answers absent unfollowed
- Sources/App/b/Use.swift:6 answers absent unfollowed
- Sources/App/b/Use.swift:9 answers absent unfollowed

## Why

`Sequence` has an `Element`, `UIViewRepresentable` a `Coordinator`, and what `Drawable` has nobody can see.
