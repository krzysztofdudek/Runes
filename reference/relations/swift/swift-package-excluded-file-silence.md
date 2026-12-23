---
id: swift-package-excluded-file-silence
language: swift
category: trap
expectation: silence
cites: "TargetSourcesBuilder.swift; try 40 of the note"
---

## Rule

A file that `exclude:` takes out is in no target, so its type does not hide a name of a library.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App", exclude: ["Old.swift"])])
```

```swift path=Sources/App/Old.swift
struct URL {}
```

```swift path=Sources/App/Use.swift
import Foundation
let u: URL? = nil
```

## Expect

- silence
- Sources/App/Use.swift:2 answers absent outside
