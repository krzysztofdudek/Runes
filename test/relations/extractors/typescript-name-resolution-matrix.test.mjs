// Moved from Yggdrasil source/cli/tests/unit/relations/extractors/typescript-name-resolution-matrix.test.ts (vitest) to node:test; the assertions are unchanged.
import { describe, it } from '../../helpers/expect.mjs';
import { runCase } from '../reference-case-runner.mjs';

/**
 * TYPESCRIPT / TSX / JAVASCRIPT NAME-RESOLUTION IDENTIFICATION MATRIX — one
 * runCase-backed test per identification case. Every case is backed by a
 * reference-catalogue doc (reference/relations/typescript/<id>.md): the embedded
 * fixture code + the documented `## Expect` outcome are the single source of truth,
 * asserted end-to-end through the REAL relation pass (extractor + path resolver over a
 * materialized project, tsconfig/package.json included) by runCase. The two relations
 * aspects (reference/relations/case-has-test + case-is-tested) enforce the 1:1
 * catalogue↔test correspondence, so this file cannot drift from the catalogue.
 *
 * TS/JS resolves imports to FILES by PATH — a cross-module reference is ALWAYS established
 * by a construct bearing a module SPECIFIER (a string literal). The specifier resolves to a
 * file by relative join, by the package root (root-absolute), by package.json `imports`,
 * by tsconfig `paths`/`baseUrl`, or by an in-repo package's `name` + `exports`/`main`;
 * everything else is external and silent. Type-only references are dependencies and give edges
 * in every spelling (statement forms, type-position `import()`, module augmentation). The cardinal invariant — ZERO false positives — outranks recall:
 * where resolution is ambiguous (two `paths` targets, two packages with one name) the
 * reference stays silent.
 */

// ─────────────────────────────────────────────────────────────────────────────
describe('MATRIX — static import forms (the specifier IS the edge; binding form is irrelevant)', () => {
  it('typescript-default-import-edge', () => runCase('typescript-default-import-edge'));
  it('typescript-named-import-edge', () => runCase('typescript-named-import-edge'));
  it('typescript-namespace-import-edge', () => runCase('typescript-namespace-import-edge'));
  it('typescript-side-effect-import-edge', () => runCase('typescript-side-effect-import-edge'));
  it('typescript-default-plus-named-import-edge', () => runCase('typescript-default-plus-named-import-edge'));
  it('typescript-import-defer-edge', () => runCase('typescript-import-defer-edge'));
});

// ─────────────────────────────────────────────────────────────────────────────
describe('MATRIX — type-only references (one rule: a type-only reference is a dependency → EDGE in every spelling)', () => {
  it('typescript-import-type-whole-statement-edge', () => runCase('typescript-import-type-whole-statement-edge'));
  it('typescript-import-type-namespace-edge', () => runCase('typescript-import-type-namespace-edge'));
  it('typescript-all-inline-type-import-edge', () => runCase('typescript-all-inline-type-import-edge'));
  it('typescript-mixed-inline-type-import-edge', () => runCase('typescript-mixed-inline-type-import-edge'));
  it('typescript-inline-type-runtime-default-edge', () => runCase('typescript-inline-type-runtime-default-edge'));
  it('typescript-typeof-import-type-query', () => runCase('typescript-typeof-import-type-query'));
  it('typescript-import-type-member-annotation', () => runCase('typescript-import-type-member-annotation'));
  it('typescript-import-type-equals-require', () => runCase('typescript-import-type-equals-require'));
  it('typescript-relative-module-augmentation', () => runCase('typescript-relative-module-augmentation'));
  it('typescript-satisfies-import-type-edge', () => runCase('typescript-satisfies-import-type-edge'));
  it('typescript-type-argument-import-type-edge', () => runCase('typescript-type-argument-import-type-edge'));
  it('typescript-bare-module-augmentation-edge', () => runCase('typescript-bare-module-augmentation-edge'));
  it('typescript-import-type-declaration-file-edge', () => runCase('typescript-import-type-declaration-file-edge'));
  it('typescript-import-type-paths-multi-target-silence', () => runCase('typescript-import-type-paths-multi-target-silence'));
});

// ─────────────────────────────────────────────────────────────────────────────
describe('MATRIX — re-exports (value and type-only re-exports alike resolve to an edge)', () => {
  it('typescript-named-reexport-edge', () => runCase('typescript-named-reexport-edge'));
  it('typescript-star-reexport-edge', () => runCase('typescript-star-reexport-edge'));
  it('typescript-namespace-reexport-edge', () => runCase('typescript-namespace-reexport-edge'));
  it('typescript-empty-reexport-edge', () => runCase('typescript-empty-reexport-edge'));
  it('typescript-export-type-whole-statement-edge', () => runCase('typescript-export-type-whole-statement-edge'));
  it('typescript-all-inline-type-reexport-edge', () => runCase('typescript-all-inline-type-reexport-edge'));
  it('typescript-mixed-inline-type-reexport-edge', () => runCase('typescript-mixed-inline-type-reexport-edge'));
  it('typescript-export-type-star-reexport-edge', () => runCase('typescript-export-type-star-reexport-edge'));
});

// ─────────────────────────────────────────────────────────────────────────────
describe('MATRIX — require axis (require / import-equals / export-assignment; no-arg + member silences)', () => {
  it('typescript-require-edge', () => runCase('typescript-require-edge'));
  it('typescript-import-equals-require-edge', () => runCase('typescript-import-equals-require-edge'));
  it('typescript-export-equals-require-edge', () => runCase('typescript-export-equals-require-edge'));
  it('typescript-require-no-argument-silence', () => runCase('typescript-require-no-argument-silence'));
  it('typescript-require-resolve-member-silence', () => runCase('typescript-require-resolve-member-silence'));
  it('typescript-cts-cjs-require-edge', () => runCase('typescript-cts-cjs-require-edge'));
});

// ─────────────────────────────────────────────────────────────────────────────
describe('MATRIX — dynamic references (string literal resolves, a mock registration included; non-literal arguments stay silent)', () => {
  it('typescript-dynamic-import-literal-edge', () => runCase('typescript-dynamic-import-literal-edge'));
  it('typescript-dynamic-import-template-silence', () => runCase('typescript-dynamic-import-template-silence'));
  it('typescript-dynamic-import-non-literal-silence', () => runCase('typescript-dynamic-import-non-literal-silence'));
  it('typescript-import-meta-resolve-silence', () => runCase('typescript-import-meta-resolve-silence'));
  it('typescript-template-no-substitution-dynamic-import-edge', () => runCase('typescript-template-no-substitution-dynamic-import-edge'));
  it('typescript-new-url-import-meta-edge', () => runCase('typescript-new-url-import-meta-edge'));
  it('typescript-new-url-exact-file-edge', () => runCase('typescript-new-url-exact-file-edge'));
  it('typescript-new-url-no-probing-silence', () => runCase('typescript-new-url-no-probing-silence'));
  it('typescript-scheme-specifier-silence', () => runCase('typescript-scheme-specifier-silence'));
  it('typescript-vi-and-jest-mock-literal-edge', () => runCase('typescript-vi-and-jest-mock-literal-edge'));
  it('typescript-test-mock-companion-forms-edge', () => runCase('typescript-test-mock-companion-forms-edge'));
});

// ─────────────────────────────────────────────────────────────────────────────
describe('MATRIX — relative resolution (relative join pins the directory; extension / package / index probing)', () => {
  it('typescript-relative-resolves-tsx-edge', () => runCase('typescript-relative-resolves-tsx-edge'));
  it('typescript-relative-resolves-js-edge', () => runCase('typescript-relative-resolves-js-edge'));
  it('typescript-nodenext-js-to-ts-edge', () => runCase('typescript-nodenext-js-to-ts-edge'));
  it('typescript-mts-mjs-rewrite-edge', () => runCase('typescript-mts-mjs-rewrite-edge'));
  it('typescript-explicit-ts-extension-edge', () => runCase('typescript-explicit-ts-extension-edge'));
  it('typescript-directory-index-edge', () => runCase('typescript-directory-index-edge'));
  it('typescript-index-mjs-cjs-edge', () => runCase('typescript-index-mjs-cjs-edge'));
  it('typescript-esm-extensionless-import-edge', () => runCase('typescript-esm-extensionless-import-edge'));
  it('typescript-package-main-directory-edge', () => runCase('typescript-package-main-directory-edge'));
  it('typescript-sibling-same-name-trap-edge', () => runCase('typescript-sibling-same-name-trap-edge'));
  it('typescript-unmapped-target-silence', () => runCase('typescript-unmapped-target-silence'));
  it('typescript-intra-node-import-silence', () => runCase('typescript-intra-node-import-silence'));
  it('typescript-import-attribute-json-edge', () => runCase('typescript-import-attribute-json-edge'));
  it('typescript-query-suffix-import-edge', () => runCase('typescript-query-suffix-import-edge'));
  it('typescript-root-absolute-specifier', () => runCase('typescript-root-absolute-specifier'));
});

// ─────────────────────────────────────────────────────────────────────────────
describe('MATRIX — project configuration (tsconfig paths/baseUrl/extends, workspace packages, package imports)', () => {
  it('typescript-tsconfig-paths-edge', () => runCase('typescript-tsconfig-paths-edge'));
  it('typescript-tsconfig-baseurl-edge', () => runCase('typescript-tsconfig-baseurl-edge'));
  it('typescript-tsconfig-extends-paths-edge', () => runCase('typescript-tsconfig-extends-paths-edge'));
  it('typescript-tsconfig-references-paths-edge', () => runCase('typescript-tsconfig-references-paths-edge'));
  it('typescript-tsconfig-references-first-project-edge', () => runCase('typescript-tsconfig-references-first-project-edge'));
  it('typescript-tsconfig-references-direct-before-nested-edge', () => runCase('typescript-tsconfig-references-direct-before-nested-edge'));
  it('typescript-tsconfig-references-subtree-order-edge', () => runCase('typescript-tsconfig-references-subtree-order-edge'));
  it('typescript-tsconfig-paths-multi-target-silence', () => runCase('typescript-tsconfig-paths-multi-target-silence'));
  it('typescript-tsconfig-alias-silence', () => runCase('typescript-tsconfig-alias-silence'));
  it('typescript-workspace-package-edge', () => runCase('typescript-workspace-package-edge'));
  it('typescript-workspace-semver-range-linked-edge', () => runCase('typescript-workspace-semver-range-linked-edge'));
  it('typescript-workspace-pnpm-range-unlinked-silence', () => runCase('typescript-workspace-pnpm-range-unlinked-silence'));
  it('typescript-workspace-pnpm-undeclared-member-silence', () => runCase('typescript-workspace-pnpm-undeclared-member-silence'));
  it('typescript-workspace-pnpm-root-declared-member-edge', () => runCase('typescript-workspace-pnpm-root-declared-member-edge'));
  it('typescript-workspace-pnpm-hoisted-undeclared-member-edge', () => runCase('typescript-workspace-pnpm-hoisted-undeclared-member-edge'));
  it('typescript-workspace-undeclared-member-npm-edge', () => runCase('typescript-workspace-undeclared-member-npm-edge'));
  it('typescript-workspace-protocol-pnpm-edge', () => runCase('typescript-workspace-protocol-pnpm-edge'));
  it('typescript-workspace-range-unsatisfied-silence', () => runCase('typescript-workspace-range-unsatisfied-silence'));
  it('typescript-workspace-unknown-manager-range-edge', () => runCase('typescript-workspace-unknown-manager-range-edge'));
  it('typescript-workspace-subpath-exports-edge', () => runCase('typescript-workspace-subpath-exports-edge'));
  it('typescript-exports-bundler-import-branch-silence', () => runCase('typescript-exports-bundler-import-branch-silence'));
  it('typescript-exports-node16-import-branch-edge', () => runCase('typescript-exports-node16-import-branch-edge'));
  it('typescript-exports-node16-require-branch-edge', () => runCase('typescript-exports-node16-require-branch-edge'));
  it('typescript-exports-custom-condition-edge', () => runCase('typescript-exports-custom-condition-edge'));
  it('typescript-exports-unmatched-custom-condition-silence', () => runCase('typescript-exports-unmatched-custom-condition-silence'));
  it('typescript-exports-no-module-settings-bundler-silence', () => runCase('typescript-exports-no-module-settings-bundler-silence'));
  it('typescript-exports-unread-preset-first-target-edge', () => runCase('typescript-exports-unread-preset-first-target-edge'));
  it('typescript-exports-unread-preset-own-node-module-edge', () => runCase('typescript-exports-unread-preset-own-node-module-edge'));
  it('typescript-exports-unread-preset-own-preserve-edge', () => runCase('typescript-exports-unread-preset-own-preserve-edge'));
  it('typescript-package-entry-outdir-main-edge', () => runCase('typescript-package-entry-outdir-main-edge'));
  it('typescript-package-entry-outdir-exports-edge', () => runCase('typescript-package-entry-outdir-exports-edge'));
  it('typescript-package-entry-outdir-trailing-slash-edge', () => runCase('typescript-package-entry-outdir-trailing-slash-edge'));
  it('typescript-package-entry-outdir-bundler-dual-edge', () => runCase('typescript-package-entry-outdir-bundler-dual-edge'));
  it('typescript-package-entry-outdir-include-root-edge', () => runCase('typescript-package-entry-outdir-include-root-edge'));
  it('typescript-package-entry-outdir-configs-disagree-silence', () => runCase('typescript-package-entry-outdir-configs-disagree-silence'));
  it('typescript-package-entry-no-tsconfig-silence', () => runCase('typescript-package-entry-no-tsconfig-silence'));
  it('typescript-exports-no-tsconfig-react-server-default-edge', () => runCase('typescript-exports-no-tsconfig-react-server-default-edge'));
  it('typescript-exports-no-tsconfig-edge-light-default-edge', () => runCase('typescript-exports-no-tsconfig-edge-light-default-edge'));
  it('typescript-exports-no-tsconfig-react-native-default-edge', () => runCase('typescript-exports-no-tsconfig-react-native-default-edge'));
  it('typescript-exports-no-tsconfig-esm-package-import-branch-edge', () => runCase('typescript-exports-no-tsconfig-esm-package-import-branch-edge'));
  it('typescript-exports-node16-dynamic-import-in-cjs-file-edge', () => runCase('typescript-exports-node16-dynamic-import-in-cjs-file-edge'));
  it('typescript-exports-node16-require-call-in-esm-package-edge', () => runCase('typescript-exports-node16-require-call-in-esm-package-edge'));
  it('typescript-exports-versioned-types-key-out-of-range-edge', () => runCase('typescript-exports-versioned-types-key-out-of-range-edge'));
  it('typescript-exports-versioned-types-key-in-range-edge', () => runCase('typescript-exports-versioned-types-key-in-range-edge'));
  it('typescript-exports-versioned-types-key-typescript-7-edge', () => runCase('typescript-exports-versioned-types-key-typescript-7-edge'));
  it('typescript-exports-bundler-dynamic-import-in-cts-file-edge', () => runCase('typescript-exports-bundler-dynamic-import-in-cts-file-edge'));
  it('typescript-exports-commonjs-module-dynamic-import-edge', () => runCase('typescript-exports-commonjs-module-dynamic-import-edge'));
  it('typescript-exports-preserve-dynamic-import-in-cts-file-edge', () => runCase('typescript-exports-preserve-dynamic-import-in-cts-file-edge'));
  it('typescript-exports-nodenext-typeof-import-in-cts-file-edge', () => runCase('typescript-exports-nodenext-typeof-import-in-cts-file-edge'));
  it('typescript-exports-resolution-mode-type-only-import-edge', () => runCase('typescript-exports-resolution-mode-type-only-import-edge'));
  it('typescript-exports-resolution-mode-import-type-edge', () => runCase('typescript-exports-resolution-mode-import-type-edge'));
  it('typescript-exports-resolution-mode-no-tsconfig-edge', () => runCase('typescript-exports-resolution-mode-no-tsconfig-edge'));
  it('typescript-exports-nodenext-type-predicate-import-type-in-cts-file-edge', () => runCase('typescript-exports-nodenext-type-predicate-import-type-in-cts-file-edge'));
  it('typescript-exports-nodenext-class-heritage-type-argument-import-type-in-cts-file-edge', () => runCase('typescript-exports-nodenext-class-heritage-type-argument-import-type-in-cts-file-edge'));
  it('typescript-exports-nodenext-call-type-argument-import-type-in-cts-file-edge', () => runCase('typescript-exports-nodenext-call-type-argument-import-type-in-cts-file-edge'));
  it('typescript-exports-nodenext-keyof-and-parenthesized-import-type-in-cts-file-edge', () => runCase('typescript-exports-nodenext-keyof-and-parenthesized-import-type-in-cts-file-edge'));
  it('typescript-exports-nodenext-template-literal-import-type-in-cts-file-edge', () => runCase('typescript-exports-nodenext-template-literal-import-type-in-cts-file-edge'));
  it('typescript-exports-nodenext-heritage-import-call-in-cts-file-edge', () => runCase('typescript-exports-nodenext-heritage-import-call-in-cts-file-edge'));
  it('typescript-workspace-duplicate-name-silence', () => runCase('typescript-workspace-duplicate-name-silence'));
  it('typescript-workspace-fixture-outside-globs-silence', () => runCase('typescript-workspace-fixture-outside-globs-silence'));
  it('typescript-workspace-member-beats-fixture-edge', () => runCase('typescript-workspace-member-beats-fixture-edge'));
  it('typescript-tsconfig-extends-workspace-member-edge', () => runCase('typescript-tsconfig-extends-workspace-member-edge'));
  it('typescript-tsconfig-extends-exports-edge', () => runCase('typescript-tsconfig-extends-exports-edge'));
  it('typescript-tsconfig-extends-package-field-edge', () => runCase('typescript-tsconfig-extends-package-field-edge'));
  it('typescript-tsconfig-extends-subpath-directory-edge', () => runCase('typescript-tsconfig-extends-subpath-directory-edge'));
  it('typescript-tsconfig-extends-subpath-directory-package-field-edge', () => runCase('typescript-tsconfig-extends-subpath-directory-package-field-edge'));
  it('typescript-workspace-nested-declaration-member-edge', () => runCase('typescript-workspace-nested-declaration-member-edge'));
  it('typescript-package-self-reference-edge', () => runCase('typescript-package-self-reference-edge'));
  it('typescript-marker-package-json-local-dependency-edge', () => runCase('typescript-marker-package-json-local-dependency-edge'));
  it('typescript-dependency-bare-path-edge', () => runCase('typescript-dependency-bare-path-edge'));
  it('typescript-package-imports-edge', () => runCase('typescript-package-imports-edge'));
  it('typescript-package-subpath-imports-silence', () => runCase('typescript-package-subpath-imports-silence'));
  it('typescript-bare-specifier-silence', () => runCase('typescript-bare-specifier-silence'));
  it('typescript-unresolved-outside-or-unfollowed-silence', () => runCase('typescript-unresolved-outside-or-unfollowed-silence'));
  it('typescript-vite-resolve-alias-edge', () => runCase('typescript-vite-resolve-alias-edge'));
  it('typescript-declaration-file-no-bundler-alias-edge', () => runCase('typescript-declaration-file-no-bundler-alias-edge'));
  it('typescript-bundler-alias-unreadable-unfollowed-silence', () => runCase('typescript-bundler-alias-unreadable-unfollowed-silence'));
  it('typescript-bundler-config-composed-unfollowed-silence', () => runCase('typescript-bundler-config-composed-unfollowed-silence'));
});

// ─────────────────────────────────────────────────────────────────────────────
describe('MATRIX — grammar recovery (statements the shipped grammar swallows into ERROR still give their edge)', () => {
  it('typescript-for-await-using-then-import-edge', () => runCase('typescript-for-await-using-then-import-edge'));
  it('typescript-tsx-import-type-args-then-import-edge', () => runCase('typescript-tsx-import-type-args-then-import-edge'));
  it('typescript-export-from-with-attributes-edge', () => runCase('typescript-export-from-with-attributes-edge'));
});

// ─────────────────────────────────────────────────────────────────────────────
describe('MATRIX — single-file components (Vue / Svelte script blocks)', () => {
  it('typescript-vue-sfc-script-import-edge', () => runCase('typescript-vue-sfc-script-import-edge'));
  it('typescript-svelte-sfc-script-import-edge', () => runCase('typescript-svelte-sfc-script-import-edge'));
});

// ─────────────────────────────────────────────────────────────────────────────
describe('MATRIX — external declarations and usage sites (not a specifier → SILENT)', () => {
  it('typescript-ambient-declare-module-silence', () => runCase('typescript-ambient-declare-module-silence'));
  it('typescript-triple-slash-reference-silence', () => runCase('typescript-triple-slash-reference-silence'));
  it('typescript-usage-site-no-import-silence', () => runCase('typescript-usage-site-no-import-silence'));
});

// ─────────────────────────────────────────────────────────────────────────────
describe('MATRIX — JavaScript (no type syntax): the same path forms resolve, no crash', () => {
  it('typescript-javascript-import-require-edge', () => runCase('typescript-javascript-import-require-edge'));
  it('typescript-exports-pattern-target-without-extension-silence', () => runCase('typescript-exports-pattern-target-without-extension-silence'));
  it('typescript-exports-pattern-target-with-extension-edge', () => runCase('typescript-exports-pattern-target-with-extension-edge'));
  it('typescript-imports-pattern-target-without-extension-silence', () => runCase('typescript-imports-pattern-target-without-extension-silence'));
  it('typescript-imports-pattern-target-with-extension-edge', () => runCase('typescript-imports-pattern-target-with-extension-edge'));
  it('typescript-resolution-mode-clause-on-next-line-edge', () => runCase('typescript-resolution-mode-clause-on-next-line-edge'));
  it('typescript-resolution-mode-two-attributes-file-format-edge', () => runCase('typescript-resolution-mode-two-attributes-file-format-edge'));
});

describe('MATRIX — a file whose lines end with a lone CR reports the line an editor shows', () => {
  it('typescript-lone-cr-line-ends-edge', () => runCase('typescript-lone-cr-line-ends-edge'));
  it('typescript-tsconfig-extends-parent-directory-root-edge', () => runCase('typescript-tsconfig-extends-parent-directory-root-edge'));
  it('typescript-tsconfig-extends-dot-directory-edge', () => runCase('typescript-tsconfig-extends-dot-directory-edge'));
  it('typescript-tsconfig-extends-parent-directory-package-field-edge', () => runCase('typescript-tsconfig-extends-parent-directory-package-field-edge'));
  it('typescript-tsconfig-extends-trailing-slash-silence', () => runCase('typescript-tsconfig-extends-trailing-slash-silence'));
  it('typescript-tsconfig-extends-two-directories-up-silence', () => runCase('typescript-tsconfig-extends-two-directories-up-silence'));
  it('typescript-tsconfig-extends-directory-path-silence', () => runCase('typescript-tsconfig-extends-directory-path-silence'));
  it('typescript-tsconfig-repeated-compiler-options-edge', () => runCase('typescript-tsconfig-repeated-compiler-options-edge'));
  it('typescript-tsconfig-wider-than-json-edge', () => runCase('typescript-tsconfig-wider-than-json-edge'));
  it('typescript-require-json-over-directory-edge', () => runCase('typescript-require-json-over-directory-edge'));
  it('typescript-require-appends-json-edge', () => runCase('typescript-require-appends-json-edge'));
  it('typescript-module-suffixes-edge', () => runCase('typescript-module-suffixes-edge'));
  it('typescript-root-dirs-edge', () => runCase('typescript-root-dirs-edge'));
  it('typescript-root-dirs-trailing-slash-edge', () => runCase('typescript-root-dirs-trailing-slash-edge'));
  it('typescript-module-suffixes-package-exports-edge', () => runCase('typescript-module-suffixes-package-exports-edge'));
  it('typescript-tsconfig-null-unsets-option-edge', () => runCase('typescript-tsconfig-null-unsets-option-edge'));
  it('typescript-tsconfig-null-unsets-paths-edge', () => runCase('typescript-tsconfig-null-unsets-paths-edge'));
  it('typescript-tsconfig-null-unsets-base-url-edge', () => runCase('typescript-tsconfig-null-unsets-base-url-edge'));
  it('typescript-tsconfig-null-unsets-module-edge', () => runCase('typescript-tsconfig-null-unsets-module-edge'));
  it('typescript-tsconfig-null-unsets-module-resolution-edge', () => runCase('typescript-tsconfig-null-unsets-module-resolution-edge'));
  it('typescript-tsconfig-null-unsets-target-edge', () => runCase('typescript-tsconfig-null-unsets-target-edge'));
  it('typescript-tsconfig-null-unsets-custom-conditions-edge', () => runCase('typescript-tsconfig-null-unsets-custom-conditions-edge'));
  it('typescript-tsconfig-null-unsets-extends-list-edge', () => runCase('typescript-tsconfig-null-unsets-extends-list-edge'));
  it('typescript-tsconfig-null-unsets-out-dir-silence', () => runCase('typescript-tsconfig-null-unsets-out-dir-silence'));
  it('typescript-tsconfig-null-unsets-declaration-dir-edge', () => runCase('typescript-tsconfig-null-unsets-declaration-dir-edge'));
  it('typescript-tsconfig-null-unsets-root-dir-edge', () => runCase('typescript-tsconfig-null-unsets-root-dir-edge'));
  it('typescript-tsconfig-null-unsets-no-emit-edge', () => runCase('typescript-tsconfig-null-unsets-no-emit-edge'));
  it('typescript-tsconfig-null-unsets-allow-js-silence', () => runCase('typescript-tsconfig-null-unsets-allow-js-silence'));
  it('typescript-tsconfig-null-unsets-check-js-silence', () => runCase('typescript-tsconfig-null-unsets-check-js-silence'));
  it('typescript-tsconfig-null-compiler-options-edge', () => runCase('typescript-tsconfig-null-compiler-options-edge'));
  it('typescript-tsconfig-null-repeated-compiler-options-edge', () => runCase('typescript-tsconfig-null-repeated-compiler-options-edge'));
  it('typescript-tsconfig-null-extends-edge', () => runCase('typescript-tsconfig-null-extends-edge'));
  it('typescript-require-json-in-mjs-edge', () => runCase('typescript-require-json-in-mjs-edge'));
});

describe('MATRIX — a stylesheet TypeScript code imports is a dependency', () => {
  it('typescript-css-side-effect-import-edge', () => runCase('typescript-css-side-effect-import-edge'));
  it('typescript-css-module-import-edge', () => runCase('typescript-css-module-import-edge'));
  it('typescript-css-inline-query-edge', () => runCase('typescript-css-inline-query-edge'));
  it('typescript-import-less-edge', () => runCase('typescript-import-less-edge'));
  it('typescript-import-less-module-edge', () => runCase('typescript-import-less-module-edge'));
});
