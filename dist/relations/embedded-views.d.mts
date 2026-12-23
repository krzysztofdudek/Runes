/** One piece of a component or a page in one language, every character outside it a space and every line end kept. */
export interface EmbeddedView {
    language: string;
    parsePath: string;
    content: string;
}
/** The script view of a single-file component the relation pass parses in place of its raw bytes. */
export interface SfcScriptView {
    /** Extractor language of the script blocks: `typescript`, `tsx` or `javascript`. */
    language: string;
    /** Path handed to the parser — the component's own path plus the grammar's extension. */
    parsePath: string;
    /** The component with every byte outside its `<script>` bodies blanked (line ends kept, a lone CR as well as an LF). */
    content: string;
}
/** A `<script>` or `<style>` element of a text: offsets into it, `contentStart` equal to `contentEnd` for an element without content. */
export interface MarkupElement {
    name: string;
    attributes: ReadonlyMap<string, string>;
    startIndex: number;
    contentStart: number;
    contentEnd: number;
}
/** The `<script>`, `<style>` and `<base>` elements of a page, or the `<script>` and `<style>` elements of a component, in the order of the text. A page gives no script that stands in `math` or in a `<template>` or a `<noscript>`, and no base that does not count. `svelte` reads `{…}` as a Svelte expression. */
export declare function findElements(content: string, kind: 'page' | 'component', svelte?: boolean): MarkupElement[];
/** The views of the pieces of a component or a page that Runes can read. Of a component: the script view `sfcScriptView` gives, when there is one, then one for each `<style>` element in order. Of a page: see `pageViews`. Empty for any other file. */
export declare function embeddedViews(filePath: string, content: string): EmbeddedView[];
/**
 * Vue and Svelte single-file components carry their imports in `<script>` blocks
 * (`<script>`, `<script setup lang="ts">`, `<script context="module">`). No shipped
 * grammar parses a whole component, so the relation pass parses a VIEW of it: every
 * byte outside a script body becomes a space (line ends are kept, a lone CR as
 * well as an LF, so every line number is the component's own), and the view is parsed with the TS, TSX or JS
 * grammar the blocks' `lang` names (`ts`/`typescript` → TS, `tsx` → TSX, otherwise
 * JS). Returns null for any other file, or a component with no script block outside
 * its HTML comments. A script element with a `src` and no body stands for the file it
 * names, as an import written over its own tag.
 */
export declare function sfcScriptView(filePath: string, content: string): SfcScriptView | null;
