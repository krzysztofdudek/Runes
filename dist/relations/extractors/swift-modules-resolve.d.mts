import { type FileSource } from '../file-view.mjs';
import { type DiagnosticSink } from '../diagnostics.mjs';
export interface SwiftModule {
    /** The name an `import` writes. */
    readonly name: string;
    /** The folder of the target, `''` for the root of the repository. */
    readonly folder: string;
    /** The folder of the manifest that declares it. */
    readonly package: string;
}
/** The module an `import` names: one of the repository, several that have the name, `outside` for a name no manifest gives, `unfollowed` when a target of that name is one whose folder is not known. */
export type SwiftImport = SwiftModule | {
    ambiguous: SwiftModule[];
} | 'outside' | 'unfollowed';
export interface SwiftModules {
    moduleOf(file: string): SwiftModule | undefined;
    /** The `.swift` files of the module, or the headers of a module of C, sorted. */
    filesOf(module: SwiftModule): readonly string[];
    moduleNamed(name: string, file: string): SwiftImport;
}
/** Whether `file` is the manifest of a package, for every compiler or for one. */
export declare const isSwiftManifest: (file: string) => boolean;
export declare function makeSwiftModules(files: FileSource, report?: DiagnosticSink): SwiftModules;
