export interface PrintNote { id: string; text: string }
export function unitMm(doc: any): number;
export function pageMm(doc: any): [number, number];
export function bleedMm(doc: any): number;
export function withBleed<T>(doc: T, by: number): T;
export function printSheet(doc: any, options?: { marks?: boolean; flat?: boolean; scene?: any }): { job: object; svg: string };
export function coloursOf(doc: any): string[];
export function checkPrint(doc: any): PrintNote[];
