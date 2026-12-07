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
    const cli = await server.ssrLoadModule(
      "/src/agents/observer/kawe-notes-cli.ts",
    );
    const options = cli.parseKaweNotesArgs(process.argv.slice(2));

    if (options.help) {
      console.log(cli.KAWE_NOTES_USAGE);
      return;
    }

    options.pagePath = resolve(process.cwd(), options.pagePath);
    if (options.bodyFile) {
      options.bodyFile = resolve(process.cwd(), options.bodyFile);
    }

    const result = cli.runKaweNotesCli(options);
    if (options.dryRun) {
      process.stdout.write(result.markdown);
      if (!result.markdown.endsWith("\n")) process.stdout.write("\n");
    }
    console.log(cli.formatKaweNotesSummary(result));
  } finally {
    await server.close();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
