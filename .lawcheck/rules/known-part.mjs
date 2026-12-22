/** Types that only gather others. A file that stops at one of them has no kind. */
const GATHERS = ['source', 'relations'];

export function check({ files: [file] }) {
  if (!GATHERS.includes(file.type)) return [];
  return [{ message: 'is of no known kind; put it where a type of .lawcheck/law.yaml says what it is for, or ask for a new type, which starts in docs/architecture.md' }];
}
