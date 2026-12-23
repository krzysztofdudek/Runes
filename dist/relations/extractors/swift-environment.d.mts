/** The key paths of SwiftUI's environment: `@Environment(\.act)`, `.environment(\.act, …)` and `.transformEnvironment(\.act)` use what adds `act` to `EnvironmentValues`, `@FocusedValue(\.card)`, `@FocusedBinding(\.card)`, `.focusedValue(\.card, …)` and `.focusedSceneValue(\.card, …)` what adds `card` to `FocusedValues`. Of a longer path, `\.act.x`, the first name is the use. */
import type { Node } from 'web-tree-sitter';
import type { SwiftFound } from './swift-scope.mjs';
export declare function swiftEnvironmentUse(node: Node): SwiftFound | undefined;
