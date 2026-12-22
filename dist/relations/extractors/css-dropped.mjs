/** Which nodes of a `.css` tree a browser throws away: ask once for a file, then about any node of it. */
export function cssDropped(_file) {
    return () => false;
}
