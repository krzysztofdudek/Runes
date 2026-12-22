const PARTIAL = /(?:^|\/)_[^/]*\.scss$/;
export function makeStyleProject(_files, _packages, _report) {
    return {
        settingsFor: () => ({ alias: () => undefined, loadPaths: [], postcssPaths: false }),
        readFromOwnFolder: ({ fromFile, language }) => language !== 'scss' || !PARTIAL.test(fromFile),
    };
}
