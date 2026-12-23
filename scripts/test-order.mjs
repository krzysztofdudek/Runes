// The order the suite starts its files in: the longest first, so no core is left waiting for one long file at the end. A file without a recorded time goes ahead of every timed one, since it may be long; with no times at all the deeper files go first (the extractor suites, which parse the most), by name from the end.
const depth = (file) => file.split('/').length;

export function longestFirst(files, times) {
  const known = (file) => (typeof times[file] === 'number' ? times[file] : Infinity);
  return [...files].sort((a, b) => (known(a) === known(b) ? depth(b) - depth(a) || (a < b ? 1 : -1) : known(b) - known(a)));
}

/** The k-th of n parts. The order without times is dealt out back and forth (1 2 2 1 for two parts), because long files of one language stand together in it, and strict turns gave one part most of them. */
export const partOf = (files, k, n) => longestFirst(files, {}).filter((_, i) => {
  const at = i % n;
  return (Math.floor(i / n) % 2 === 0 ? at : n - 1 - at) === k - 1;
});
