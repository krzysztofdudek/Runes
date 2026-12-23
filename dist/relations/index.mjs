/**
 * @chrisdudek/runes/relations
 *
 * Relation extraction: per-language extractors that turn a syntax tree into declared symbols and ordered candidate groups, the symbol table, the three-state resolver (resolved, ambiguous, absent), and per-language path resolution against the files on disk. Files are grouped by an injected owner lookup; Runes never knows what an owner is.
 *
 * This index is the stable 1.x surface (docs/api.md), and it holds only what a family tool imports today. A language's extractor is reached through `extractorForLanguage`; only `csharpExtractor` is exported by name, because a consumer imports it. The per-language resolution helpers behind `makeResolvePathToFile` and the extractors are internal: they stay in their modules and may change in any release.
 */
export { RUNES_VERSION as version } from '../version.mjs';
export { extractorForLanguage } from './extractors/registry.mjs';
export { sfcScriptView, embeddedViews } from './embedded-views.mjs';
export { parsePsr4 } from './extractors/php-resolve.mjs';
export { includeUses } from './extractors/c-cpp-shared.mjs';
export { csharpExtractor, extractCsharpRefs, assembleCsharpCandidates } from './extractors/csharp.mjs';
import { csharpProjectScopesFrom } from './extractors/csharp-project.mjs';
import { csharpReachabilityFrom } from './extractors/csharp-reach.mjs';
import { diskFileView } from './file-view.mjs';
export { SymbolTable } from './symbol-table.mjs';
export { makeResolver, resolveDetectedEdges } from './resolver.mjs';
export { makeResolvePathToFile } from './resolve-path.mjs';
export { listedFileView } from './file-view.mjs';
/**
 * Build the per-file project scope for every C# file. `projectRoot` is the absolute repository root the repo-relative `files[].path` values are relative to. `options.files`, when given, is the view of the repository the project files are found and read through (see `FileView`): a `.csproj` or `Directory.Build.props` the view does not list does not exist; without it the disk under `projectRoot` is read. Deterministic: directory listings are sorted, projects are processed in sorted order, and each returned list is in a stable order.
 */
export function buildCsharpProjectScopes(projectRoot, files, options) {
    return csharpProjectScopesFrom(options?.files ?? diskFileView(projectRoot, false), files);
}
/**
 * The reference graph of the C# projects of a repository, as a predicate the resolver asks. `projectRoot` is the repository root the repo-relative `csFiles` are relative to; `options.files`, when given, is the view the project files are found and read through (see `FileView`): a project file the view does not list does not exist; without it the disk under `projectRoot` is read. A file not in `csFiles`, or under no project file, has no project facts, and a pair with such a file is `unknown`. Deterministic: the answer depends only on the files read.
 */
export function buildCsharpReachability(projectRoot, csFiles, options) {
    return csharpReachabilityFrom(options?.files ?? diskFileView(projectRoot, false), csFiles);
}
