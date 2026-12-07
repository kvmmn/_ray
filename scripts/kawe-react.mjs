import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

async function main() {
  const server = await createServer({
    root,
    configFile: false,
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
    logLevel: "error",
    optimizeDeps: { noDiscovery: true },
  });

  try {
    const cli = await server.ssrLoadModule("/src/nest/kawe-reaction-cli.ts");
    const options = cli.parseKaweReactionArgs(process.argv.slice(2));

    if (options.help) {
      console.log(cli.KAWE_REACTION_USAGE);
      return;
    }

    options.storePath = resolve(process.cwd(), options.storePath);
    if (options.sheetPath) {
      options.sheetPath = resolve(process.cwd(), options.sheetPath);
    }
    if (options.noteFile) {
      options.noteFile = resolve(process.cwd(), options.noteFile);
    }

    const result = cli.runKaweReactionCli(options);
    if (result.mode === "search") {
      for (const row of result.matches) {
        console.log(JSON.stringify(row));
      }
    }
    console.error(cli.formatKaweReactionSummary(result));
  } finally {
    await server.close();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
