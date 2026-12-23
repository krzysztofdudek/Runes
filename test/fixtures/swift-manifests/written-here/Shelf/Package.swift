// swift-tools-version: 6.2
import PackageDescription

let package = Package(
    name: "Shelf",
    products: [.library(name: "Shelf", targets: ["Shelf"])],
    dependencies: [
        .package(url: "https://example.com/labels", branch: "main"),
        .package(name: "Teapot", path: "../Teapot"),
        .package(name: "Kettle", path: "../Kettle"),
    ],
    targets: [
        .target(name: "Shelf", dependencies: [.product(name: "Teapot", package: "Teapot"), .product(name: "Labels", package: "labels")]),
    ]
)
