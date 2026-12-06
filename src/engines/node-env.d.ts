/** Minimal Node `process.env` typing without pulling in @types/node. */
declare const process: {
  env: Record<string, string | undefined>;
};
