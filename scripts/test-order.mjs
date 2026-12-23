// The order the suite starts its files in: the longest first, so no core is left waiting for one long file at the end. A file without a recorded time goes ahead of every timed one, since it may be long; with no times at all the deeper files go first (the extractor suites, which parse the most), by name from the end.
const depth = (file) => file.split('/').length;

export function longestFirst(files, times) {
  const known = (file) => (typeof times[file] === 'number' ? times[file] : Infinity);
  return [...files].sort((a, b) => (known(a) === known(b) ? depth(b) - depth(a) || (a < b ? 1 : -1) : known(b) - known(a)));
}

/** The k-th of n parts: every n-th file of the order without times, so the files that are likely long are spread over the parts. */
export const partOf = (files, k, n) => longestFirst(files, {}).filter((_, i) => i % n === k - 1);
