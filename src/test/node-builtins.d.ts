/* The browser tsconfig has no @types/node; these cover the few builtins the test scripts call. */
declare module "node:child_process" {
  export function execFileSync(file: string, args: string[], options: { encoding: string }): string;
}
declare module "node:url" {
  export function fileURLToPath(url: string): string;
}
declare module "node:path" {
  export function dirname(p: string): string;
  export function join(...parts: string[]): string;
}
declare module "node:fs" {
  export function readFileSync(path: string, encoding: string): string;
  export function writeFileSync(path: string, text: string): void;
  export function mkdirSync(path: string, options: { recursive: boolean }): void;
  export function mkdtempSync(prefix: string): string;
  export function rmSync(path: string, options: { recursive: boolean; force: boolean }): void;
}
declare module "node:os" {
  export function tmpdir(): string;
}
declare module "node:module" {
  export function createRequire(from: string): { resolve(name: string): string };
}
