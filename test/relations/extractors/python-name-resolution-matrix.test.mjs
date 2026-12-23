// Moved from Yggdrasil source/cli/tests/unit/relations/extractors/python-name-resolution-matrix.test.ts (vitest) to node:test; the assertions are unchanged.
import { describe, it } from '../../helpers/expect.mjs';
import { runCase } from '../reference-case-runner.mjs';

/**
 * PYTHON NAME-RESOLUTION IDENTIFICATION MATRIX — one runCase-backed test per
 * identification case. Every case is backed by a reference-catalogue doc
 * (reference/relations/python/<id>.md): the embedded fixture code + the documented
 * `## Expect` outcome are the single source of truth, asserted end-to-end through the
 * REAL relation pass (extractor + module-path resolver) by runCase. The two relations
 * aspects (reference/relations/case-has-test + case-is-tested) enforce the 1:1
 * catalogue↔test correspondence, so this file cannot drift from the catalogue.
 *
 * THE GROUP B (path-axis) DECISION (.plans/2026-06-14-import-only-languages-decision.md):
 * Python resolves an import to a FILE by module-path = file-path, NOT by namespace-relative
 * simple-NAME binding. There is no §-precedence simple-name trap (that drives the symbol
 * languages). A cross-module reference is ALWAYS established by an `import` /
 * `from … import` statement whose operand is a MODULE PATH; usage-site references (class
 * bases, decorators, calls, type hints) carry no new edge — the import already established
 * the dependency. The local binding form — plain, aliased, star, relative — is irrelevant
 * to the edge; every form names the same real module path. The cardinal invariant — ZERO
 * false positives, a hard wall with no adopter waiver — outranks recall; a missed edge is a
 * tolerated false-NEGATIVE.
 *
 * The catalogue covers the research enumeration (.plans/2026-06-15-python-name-resolution-
 * research.md): the edge-bearing import forms — plain/aliased/multi `import` (A1–A3), the
 * `from M import x` module + longest-match submodule candidate (B1, both the name-in-module
 * and the submodule-file half), relative sibling and parent climb (C1–C3), star (E1),
 * conditional / function-local / TYPE_CHECKING placements (F1–F3), the PEP 420 namespace
 * SUBMODULE (D3a), and the re-export chain (E3) — and the silences: `from __future__` (E4),
 * dynamic importlib/__import__ (E5), the namespace PACKAGE OBJECT (D3b), stdlib (PY6) and
 * external (PY6) resolution misses, an unmapped module (PY7 coverage gap), an intra-node
 * sibling, the relative climb-above-root escape (C4), and the `__all__` assignment (E2).
 * Each case asserts the SPEC-CORRECT, zero-FP outcome: an edge to the file the module path
 * names, or silence.
 */

// ─────────────────────────────────────────────────────────────────────────────
describe('MATRIX — absolute import forms (module-path = file-path; the operand is the edge)', () => {
  it('python-plain-import-edge', () => runCase('python-plain-import-edge'));
  it('python-aliased-import-edge', () => runCase('python-aliased-import-edge'));
  it('python-multi-name-import-edge', () => runCase('python-multi-name-import-edge'));
});

// ─────────────────────────────────────────────────────────────────────────────
describe('MATRIX — from-import (module + longest-match submodule candidate, never a phantom)', () => {
  it('python-from-import-absolute-edge', () => runCase('python-from-import-absolute-edge'));
  it('python-from-import-submodule-edge', () => runCase('python-from-import-submodule-edge'));
});

// ─────────────────────────────────────────────────────────────────────────────
describe('MATRIX — relative imports (directory-pinned climb by dot-count)', () => {
  it('python-relative-sibling-import-edge', () => runCase('python-relative-sibling-import-edge'));
  it('python-relative-parent-import-edge', () => runCase('python-relative-parent-import-edge'));
  it('python-relative-member-of-module-edge', () => runCase('python-relative-member-of-module-edge'));
});

// ─────────────────────────────────────────────────────────────────────────────
describe('MATRIX — star / placement variants (whole-tree walk catches every placement)', () => {
  it('python-star-import-edge', () => runCase('python-star-import-edge'));
  it('python-conditional-import-edge', () => runCase('python-conditional-import-edge'));
  it('python-function-local-import-edge', () => runCase('python-function-local-import-edge'));
  it('python-type-checking-import-edge', () => runCase('python-type-checking-import-edge'));
});

// ─────────────────────────────────────────────────────────────────────────────
// PEP 420 namespace packages: a SUBMODULE inside one resolves (the file is probed
// directly, __init__-independently); the namespace PACKAGE OBJECT itself silences (no
// single backing file). Plus the re-export chain (each end resolved by file path,
// the chain deliberately not traced).
describe('MATRIX — namespace packages and re-exports (submodule edge / package-object silence)', () => {
  it('python-namespace-submodule-edge', () => runCase('python-namespace-submodule-edge'));
  it('python-reexport-chain-edge', () => runCase('python-reexport-chain-edge'));
  it('python-namespace-package-object-silence', () =>
    runCase('python-namespace-package-object-silence'));
});

// ─────────────────────────────────────────────────────────────────────────────
describe('MATRIX — dynamic / future / external (resolution miss or non-import → SILENCE)', () => {
  it('python-future-import-silence', () => runCase('python-future-import-silence'));
  it('python-dynamic-importlib-silence', () => runCase('python-dynamic-importlib-silence'));
  it('python-stdlib-import-silence', () => runCase('python-stdlib-import-silence'));
  it('python-external-import-silence', () => runCase('python-external-import-silence'));
  it('python-all-export-silence', () => runCase('python-all-export-silence'));
});

// ─────────────────────────────────────────────────────────────────────────────
describe('MATRIX — coverage / granularity / escape silences (zero false positives)', () => {
  it('python-unmapped-module-silence', () => runCase('python-unmapped-module-silence'));
  it('python-intra-node-import-silence', () => runCase('python-intra-node-import-silence'));
  it('python-relative-escape-silence', () => runCase('python-relative-escape-silence'));
});

// ─────────────────────────────────────────────────────────────────────────────
// Source roots: only directories outside a regular package are sys.path-like roots
// (an ancestor package's same-named module never shadows the stdlib or an installed
// library), and roots are also discovered repo-wide from project manifests (src
// layout, uv/Poetry workspace members) without letting them shadow the stdlib.
describe('MATRIX — source roots (ancestor packages are not roots; discovered project roots)', () => {
  it('python-stdlib-shadowed-by-ancestor-module-silence', () =>
    runCase('python-stdlib-shadowed-by-ancestor-module-silence'));
  it('python-src-layout-tests-edge', () => runCase('python-src-layout-tests-edge'));
  it('python-config-root-pyproject-where-edge', () => runCase('python-config-root-pyproject-where-edge'));
  it('python-config-root-setup-cfg-package-dir-edge', () => runCase('python-config-root-setup-cfg-package-dir-edge'));
  it('python-config-root-maturin-python-source-edge', () => runCase('python-config-root-maturin-python-source-edge'));
  it('python-config-root-pdm-package-dir-edge', () => runCase('python-config-root-pdm-package-dir-edge'));
  it('python-config-root-hatch-sources-edge', () => runCase('python-config-root-hatch-sources-edge'));
  it('python-config-root-hatch-wheel-sources-alone-silence', () => runCase('python-config-root-hatch-wheel-sources-alone-silence'));
  it('python-module-under-two-roots-ambiguous-silence', () => runCase('python-module-under-two-roots-ambiguous-silence'));
  it('python-workspace-member-edge', () => runCase('python-workspace-member-edge'));
  it('python-workspace-stdlib-name-silence', () => runCase('python-workspace-stdlib-name-silence'));
  it('python-namespace-package-not-a-root-edge', () => runCase('python-namespace-package-not-a-root-edge'));
  it('python-pkgutil-namespace-across-distributions-edge', () => runCase('python-pkgutil-namespace-across-distributions-edge'));
  it('python-test-fixture-project-roots-only-itself-edge', () => runCase('python-test-fixture-project-roots-only-itself-edge'));
  it('python-own-namespace-dir-under-root-not-a-root-edge', () => runCase('python-own-namespace-dir-under-root-not-a-root-edge'));
  it('python-script-subdir-beside-src-not-a-root-silence', () => runCase('python-script-subdir-beside-src-not-a-root-silence'));
  it('python-workspace-member-tests-package-edge', () => runCase('python-workspace-member-tests-package-edge'));
  it('python-package-self-import-beside-src-edge', () => runCase('python-package-self-import-beside-src-edge'));
  it('python-pytest-basedir-beside-src-edge', () => runCase('python-pytest-basedir-beside-src-edge'));
  it('python-pytest-basedir-namespace-under-src-edge', () => runCase('python-pytest-basedir-namespace-under-src-edge'));
});

// ─────────────────────────────────────────────────────────────────────────────
describe('MATRIX — newer import syntax and report shape', () => {
  it('python-lazy-import-edge', () => runCase('python-lazy-import-edge'));
  it('python-from-import-single-report', () => runCase('python-from-import-single-report'));
  it('python-unresolved-outside-or-unfollowed-silence', () => runCase('python-unresolved-outside-or-unfollowed-silence'));
});

describe('MATRIX — a file whose lines end with a lone CR reports the line an editor shows', () => {
  it('python-lone-cr-line-ends-edge', () => runCase('python-lone-cr-line-ends-edge'));
  it('python-config-root-hatch-sources-rewrite-silence', () => runCase('python-config-root-hatch-sources-rewrite-silence'));
  it('python-config-root-inline-find-edge', () => runCase('python-config-root-inline-find-edge'));
  it('python-config-root-named-package-dir-edge', () => runCase('python-config-root-named-package-dir-edge'));
  it('python-config-root-outside-where-silence', () => runCase('python-config-root-outside-where-silence'));
  it('python-config-root-package-dir-renamed-silence', () => runCase('python-config-root-package-dir-renamed-silence'));
  it('python-config-root-poetry-packages-table-edge', () => runCase('python-config-root-poetry-packages-table-edge'));
  it('python-config-root-poetry-packages-to-silence', () => runCase('python-config-root-poetry-packages-to-silence'));
  it('python-config-root-pytest-ini-wins-silence', () => runCase('python-config-root-pytest-ini-wins-silence'));
  it('python-config-root-pytest-pythonpath-beside-named-root-silence', () => runCase('python-config-root-pytest-pythonpath-beside-named-root-silence'));
  it('python-config-root-pytest-pythonpath-over-project-dir-edge', () => runCase('python-config-root-pytest-pythonpath-over-project-dir-edge'));
  it('python-config-root-pytest-pythonpath-over-src-edge', () => runCase('python-config-root-pytest-pythonpath-over-src-edge'));
  it('python-config-root-pytest-pythonpath-package-dir-edge', () => runCase('python-config-root-pytest-pythonpath-package-dir-edge'));
  it('python-config-root-pytest-toml-wins-edge', () => runCase('python-config-root-pytest-toml-wins-edge'));
  it('python-config-root-pytest-tox-before-setup-cfg-edge', () => runCase('python-config-root-pytest-tox-before-setup-cfg-edge'));
  it('python-config-root-setup-cfg-package-dir-renamed-silence', () => runCase('python-config-root-setup-cfg-package-dir-renamed-silence'));
  it('python-config-root-uv-module-root-empty-edge', () => runCase('python-config-root-uv-module-root-empty-edge'));
  it('python-config-root-uv-module-root-missing-silence', () => runCase('python-config-root-uv-module-root-missing-silence'));
  it('python-config-root-uv-module-root-over-src-edge', () => runCase('python-config-root-uv-module-root-over-src-edge'));
  it('python-config-root-setuptools-cfg-find-edge', () => runCase('python-config-root-setuptools-cfg-find-edge'));
  it('python-config-root-setuptools-cfg-find-namespace-edge', () => runCase('python-config-root-setuptools-cfg-find-namespace-edge'));
  it('python-config-root-setuptools-cfg-list-edge', () => runCase('python-config-root-setuptools-cfg-list-edge'));
  it('python-config-root-setuptools-empty-packages-silence', () => runCase('python-config-root-setuptools-empty-packages-silence'));
  it('python-config-root-setuptools-find-edge', () => runCase('python-config-root-setuptools-find-edge'));
  it('python-config-root-setuptools-find-exclude-edge', () => runCase('python-config-root-setuptools-find-exclude-edge'));
  it('python-config-root-setuptools-find-include-edge', () => runCase('python-config-root-setuptools-find-include-edge'));
  it('python-config-root-setuptools-find-inline-edge', () => runCase('python-config-root-setuptools-find-inline-edge'));
  it('python-config-root-setuptools-listed-only-in-src-silence', () => runCase('python-config-root-setuptools-listed-only-in-src-silence'));
  it('python-config-root-setuptools-flat-left-out-own-file-edge', () => runCase('python-config-root-setuptools-flat-left-out-own-file-edge'));
  it('python-config-root-setuptools-flat-listed-edge', () => runCase('python-config-root-setuptools-flat-listed-edge'));
  it('python-config-root-setuptools-flat-module-left-out-silence', () => runCase('python-config-root-setuptools-flat-module-left-out-silence'));
  it('python-config-root-setuptools-flat-package-left-out-silence', () => runCase('python-config-root-setuptools-flat-package-left-out-silence'));
  it('python-config-root-setuptools-flat-services-config-silence', () => runCase('python-config-root-setuptools-flat-services-config-silence'));
  it('python-config-root-setuptools-list-subpackage-unlisted-edge', () => runCase('python-config-root-setuptools-list-subpackage-unlisted-edge'));
  it('python-config-root-setuptools-flat-subpackage-unlisted-edge', () => runCase('python-config-root-setuptools-flat-subpackage-unlisted-edge'));
  it('python-config-root-setuptools-find-include-subpackage-edge', () => runCase('python-config-root-setuptools-find-include-subpackage-edge'));
  it('python-config-root-setuptools-find-exclude-subpackage-silence', () => runCase('python-config-root-setuptools-find-exclude-subpackage-silence'));
  it('python-config-root-setuptools-flat-subpackage-two-projects-silence', () => runCase('python-config-root-setuptools-flat-subpackage-two-projects-silence'));
  it('python-config-root-setuptools-packages-list-edge', () => runCase('python-config-root-setuptools-packages-list-edge'));
  it('python-config-root-setuptools-packages-subpackage-edge', () => runCase('python-config-root-setuptools-packages-subpackage-edge'));
  it('python-config-root-setuptools-py-modules-edge', () => runCase('python-config-root-setuptools-py-modules-edge'));
  it('python-config-root-setuptools-list-left-out-silence', () => runCase('python-config-root-setuptools-list-left-out-silence'));
  it('python-config-root-setuptools-list-left-out-own-file-edge', () => runCase('python-config-root-setuptools-list-left-out-own-file-edge'));
  it('python-config-root-setuptools-find-include-left-out-silence', () => runCase('python-config-root-setuptools-find-include-left-out-silence'));
  it('python-config-root-setuptools-find-exclude-left-out-silence', () => runCase('python-config-root-setuptools-find-exclude-left-out-silence'));
  it('python-config-root-setuptools-find-pattern-dotted-edge', () => runCase('python-config-root-setuptools-find-pattern-dotted-edge'));
  it('python-config-root-setuptools-find-pattern-set-silence', () => runCase('python-config-root-setuptools-find-pattern-set-silence'));
  it('python-config-root-setuptools-cfg-find-module-left-out-silence', () => runCase('python-config-root-setuptools-cfg-find-module-left-out-silence'));
  it('python-config-root-setuptools-cfg-find-include-left-out-silence', () => runCase('python-config-root-setuptools-cfg-find-include-left-out-silence'));
  it('python-config-root-setuptools-py-modules-left-out-silence', () => runCase('python-config-root-setuptools-py-modules-left-out-silence'));
  it('python-config-root-setuptools-empty-py-modules-silence', () => runCase('python-config-root-setuptools-empty-py-modules-silence'));
  it('python-config-root-setuptools-backend-path-both-silence', () => runCase('python-config-root-setuptools-backend-path-both-silence'));
  it('python-config-root-setuptools-backend-path-one-own-file-edge', () => runCase('python-config-root-setuptools-backend-path-one-own-file-edge'));
  it('python-config-root-setuptools-backend-path-one-elsewhere-silence', () => runCase('python-config-root-setuptools-backend-path-one-elsewhere-silence'));
  it('python-config-root-setuptools-setup-py-both-silence', () => runCase('python-config-root-setuptools-setup-py-both-silence'));
  it('python-config-root-setuptools-services-share-src-edge', () => runCase('python-config-root-setuptools-services-share-src-edge'));
  it('python-config-root-setuptools-services-share-src-neighbour-silence', () => runCase('python-config-root-setuptools-services-share-src-neighbour-silence'));
  it('python-config-root-setuptools-left-out-package-own-import-edge', () => runCase('python-config-root-setuptools-left-out-package-own-import-edge'));
  it('python-config-root-pytest-pythonpath-namespace-across-distributions-edge', () => runCase('python-config-root-pytest-pythonpath-namespace-across-distributions-edge'));
  it('python-config-root-pytest-pythonpath-parent-dir-edge', () => runCase('python-config-root-pytest-pythonpath-parent-dir-edge'));
  it('python-config-root-pytest-pythonpath-shell-words-edge', () => runCase('python-config-root-pytest-pythonpath-shell-words-edge'));
  it('python-config-root-pytest-pythonpath-package-before-namespace-edge', () => runCase('python-config-root-pytest-pythonpath-package-before-namespace-edge'));
  it('python-config-root-pytest-pythonpath-extended-package-edge', () => runCase('python-config-root-pytest-pythonpath-extended-package-edge'));
  it('python-config-root-package-dir-named-beside-empty-edge', () => runCase('python-config-root-package-dir-named-beside-empty-edge'));
  it('python-config-root-package-dir-renamed-beside-empty-silence', () => runCase('python-config-root-package-dir-renamed-beside-empty-silence'));
  it('python-config-root-package-dir-unnamed-package-edge', () => runCase('python-config-root-package-dir-unnamed-package-edge'));
  it('python-config-root-hatch-build-packages-edge', () => runCase('python-config-root-hatch-build-packages-edge'));
  it('python-config-root-uv-module-root-without-backend-edge', () => runCase('python-config-root-uv-module-root-without-backend-edge'));
});
