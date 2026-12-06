// Minimal ambient declarations for Node built-ins used by the headless PNG
// encoder and Node test suite when @types/node is not installed.
declare module "node:zlib" {
  export function deflateSync(
    buf: ArrayBufferView | string,
    options?: { level?: number },
  ): Uint8Array;
}

declare module "node:child_process" {
  export function execFileSync(
    file: string,
    args?: readonly string[],
    options?: { cwd?: string; encoding?: string },
  ): string | Uint8Array;
}

declare module "node:fs" {
  export function mkdtempSync(prefix: string): string;
  export function readFileSync(path: string): Uint8Array;
  export function rmSync(
    path: string,
    options?: { recursive?: boolean; force?: boolean },
  ): void;
}

declare module "node:os" {
  export function tmpdir(): string;
}

declare module "node:path" {
  export function join(...paths: string[]): string;
}
