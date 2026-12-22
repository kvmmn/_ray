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
    const cli = await server.ssrLoadModule("/src/nest/day.ts");
    const options = cli.parseDayArgs(process.argv.slice(2));

    if (options.help) {
      console.log(cli.DAY_USAGE);
      return;
    }

    const result = await cli.runDay({
      beats: options.beats,
      archiveDir: resolve(process.cwd(), options.archiveDir),
      checkpointPath: options.checkpointPath
        ? resolve(process.cwd(), options.checkpointPath)
        : undefined,
      stateInPath: options.stateInPath
        ? resolve(process.cwd(), options.stateInPath)
        : undefined,
      stateOutPath: options.stateOutPath
        ? resolve(process.cwd(), options.stateOutPath)
        : undefined,
      entryCheckpointsPath: options.entryCheckpointsPath
        ? resolve(process.cwd(), options.entryCheckpointsPath)
        : undefined,
    });

    console.log(cli.formatDaySummary(result));
  } finally {
    await server.close();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
