import { agreed } from './css-less-shared.mjs';
import { fileLookup, resolveCssAddress, type StyleResolveDeps } from './css-resolve.mjs';
import type { StyleAnswer, StyleUse } from './types.mjs';

/** The conditions of `exports` each tool holds for a file of a `url()`, its build mode aside (asked of Vite 8.4.5 and of webpack 5.114.2 with css-loader 7.1.5). `style`, which both hold for a stylesheet, is not among them. */
const HELD = { vite: ['import', 'browser', 'module', 'default'], webpack: ['browser', 'webpack', 'default'] };
const MODES = ['development', 'production'];

/** The file an asset address names (`url`, `url-string`): read once for each tool and each mode of a build, and an edge needs one file from them all. */
export function resolveCssUrl(use: StyleUse, deps: StyleResolveDeps): StyleAnswer {
  const tools = deps.project.settingsFor(use.fromFile).bundler?.tools ?? (['vite', 'webpack'] as const);
  const lookup = fileLookup(deps.files);
  return agreed(tools.flatMap((tool) => MODES.map((mode) => resolveCssAddress(use, deps, { ...lookup, package: { ...lookup.package, conditions: [...HELD[tool], mode] } }))));
}
