# Local deepmerge security backport

Based on TehShrike/deepmerge 4.3.1, MIT license retained. This is a local fork, not an upstream patched release. Used only by development tooling (Jest and the Nest webpack checker).

GHSA-gcqx-w48m-w2h4: https://github.com/advisories/GHSA-gcqx-w48m-w2h4

All three destination writes in mergeObject use Object.defineProperty to create enumerable, configurable, writable own data properties. This prevents __proto__ setters from changing the returned object's prototype, including target-copy, null-prototype source and nested cloning paths. Other merge behavior is unchanged. No install scripts or runtime dependencies.

Regression: node --test test/dependency-security.spec.cjs. Also run Jest with coverage and Nest CLI build. npm audit does not assess the local fork; regression tests and review are required in addition to audit. Replace the override with an upstream patched version when one becomes available.
