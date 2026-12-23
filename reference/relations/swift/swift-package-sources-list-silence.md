---
id: swift-package-sources-list-silence
language: swift
category: trap
expectation: silence
cites: "TargetSourcesBuilder.swift; try 40 of the note"
---

## Rule

A file `sources:` does not list is in no target, and its type hides nothing.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App", sources: ["Main"])])
```

```swift path=Sources/App/Main/Use.swift
import Foundation
let u: URL? = nil
```

```swift path=Sources/App/Old/URL.swift
struct URL {}
```

## Expect

- silence
- Sources/App/Main/Use.swift:2 answers absent outside
