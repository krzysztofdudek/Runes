---
id: swift-value-of-the-same-file-silence
language: swift
category: trap
expectation: silence
cites: "The Swift Programming Language, Declarations, Constant Declaration"
---

## Rule

A value written with a capital letter that the file itself declares, at its top or in a type around the use, is the file's own, as a type of it is, and so is a member of it. There is nothing to report.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Buffer.swift
let MAX_SIZE = 4096
let size = UInt32(MAX_SIZE)
struct Buffer { static let LIMIT = 1
  func f() -> UInt32 { UInt32(LIMIT) } }
let bits = MAX_SIZE.bitWidth
```

## Expect

- silence
- Sources/App/a/Buffer.swift:2 answers absent outside
- Sources/App/a/Buffer.swift:2 answers resolved Sources/App/a/Buffer.swift
- Sources/App/a/Buffer.swift:4 answers absent outside
- Sources/App/a/Buffer.swift:4 answers resolved Sources/App/a/Buffer.swift
- Sources/App/a/Buffer.swift:5 answers resolved Sources/App/a/Buffer.swift
