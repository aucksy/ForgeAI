// Types for selfHostFonts.mjs (R-631 D2), so vite.config.ts and the tests type-check against it.
export interface FontResponse {
  ok: boolean;
  status: number;
  text(): Promise<string>;
  arrayBuffer(): Promise<ArrayBuffer>;
}
export type FontFetch = (url: string, init?: { headers?: Record<string, string>; signal?: AbortSignal }) => Promise<FontResponse>;
export interface FontFace {
  subset: string;
  block: string;
  url: string;
}
export const FONT_CSS_URL: string;
export const KEEP_SUBSETS: Set<string>;
export const OUT_DIR: string;
export const BASE: string;
export const WAITS: number[];
export function pickFaces(css: string): FontFace[];
export function fontFileName(url: string): string;
export function localCss(faces: FontFace[], base?: string): string;
export function selfHostFonts(opts?: { outDir?: string; fetchImpl?: FontFetch; strict?: boolean; force?: boolean; pause?: (ms: number) => Promise<void> }): Promise<boolean>;
export function selfHostFontsPlugin(): {
  name: string;
  configResolved(config: { command: string }): void;
  buildStart(): Promise<void>;
};
