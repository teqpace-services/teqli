export interface Table { columns: string[]; rows: Record<string, string>[] }
export function parseTable(text: string): Table;
export function fieldsOf(doc: any): string[];
export function fillIn<T>(doc: T, row: Record<string, string>, options?: { measure?: (text: string, look: any) => number; picture?: (name: string) => any }): T;
export function nameRows(table: Table): string[];
export function fontMeasure(fonts: { family: string; weight: number; bytes: Uint8Array }[]): (text: string, look: any) => number;
