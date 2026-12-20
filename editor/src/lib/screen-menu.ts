import { editor } from "./editor.svelte";
import type { Entry } from "./menus";

/** What can be done with a screen, wherever it's right-clicked. */
export function screenMenu(id: string): Entry[][] {
  const page = editor.pageOf(id), elsewhere = editor.pages.filter((p) => p !== page);
  return [
    [...(editor.home === id || !editor.many ? [] : [{ name: "The app opens here", icon: "home" as const, run: () => editor.setHome(id) }]), { name: "Play from here", icon: "play", run: () => { editor.go(id); editor.playing = true; } }],
    [{ name: "Rename", icon: "pencil", run: () => (editor.naming = id) }, { name: "Make a copy", icon: "copy", run: () => editor.copyScreen(id) }, { name: "Add a screen after it", icon: "plus", run: () => editor.addScreen(undefined, "", id) }],
    elsewhere.slice(0, 8).map((p) => ({ name: `Move to ${p.name}`, icon: "right", run: () => editor.screenToPage(id, p.id) })),
    editor.many ? [{ name: "Delete", icon: "trash", run: () => editor.removeScreen(id) }] : [],
  ].filter((g) => g.length) as Entry[][];
}
export function pageMenu(id: string): Entry[][] {
  return [[{ name: "Rename", icon: "pencil", run: () => (editor.naming = id) }, { name: "Add a page", icon: "plus", run: () => editor.addPage() }], ...(editor.pages.length > 1 ? [[{ name: "Delete this page", icon: "trash" as const, run: () => editor.removePage(id) }]] : [])] as Entry[][];
}
export const openMenu = (e: MouseEvent, items: Entry[][]) => { e.preventDefault(); e.stopPropagation(); editor.menuAt = { x: e.clientX, y: e.clientY, under: [], items }; };
export const nameField = (done: (name: string) => void) => ({
  onblur: (e: FocusEvent & { currentTarget: HTMLInputElement }) => { if (editor.naming) { editor.naming = ""; done(e.currentTarget.value); } },
  onkeydown: (e: KeyboardEvent & { currentTarget: HTMLInputElement }) => { e.stopPropagation(); if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") editor.naming = ""; },
});
export const pickAll = (el: HTMLInputElement) => { el.focus(); el.select(); };
