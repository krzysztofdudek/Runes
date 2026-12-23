---
id: swift-import-c-target-edge
language: swift
category: import
expectation: edge
cites: "SwiftPM, C language targets; try 25 of the note"
---

## Rule

The module of a C target is its headers.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "CShim"), .target(name: "App", dependencies: ["CShim"])])
```

```swift path=Sources/CShim/include/shim.h
int shim(void);
```

```swift path=Sources/CShim/shim.c
int shim(void) { return 1; }
```

```swift path=Sources/App/Use.swift
import CShim
```

## Expect

- Sources/App/Use.swift:1 -> node:include
