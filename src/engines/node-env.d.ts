/** Minimal Node `process` typing without pulling in @types/node. */
declare const process: {
  cwd(): string;
  env: Record<string, string | undefined>;
  stdout: { write(chunk: string): boolean };
};
