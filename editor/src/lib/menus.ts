import type { IconName } from "./Icon.svelte";

/** One line in a right-click menu. */
export interface Entry { name: string; icon?: IconName; keys?: string; colour?: string; run: () => unknown }
