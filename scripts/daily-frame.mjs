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
    const cli = await server.ssrLoadModule("/src/render/daily-frame-cli.ts");
    const options = cli.parseDailyFrameArgs(process.argv.slice(2));

    if (options.help) {
      console.log(cli.DAILY_FRAME_USAGE);
      return;
    }

    if (options.archiveDir) {
      options.archiveDir = resolve(process.cwd(), options.archiveDir);
    }
    options.outDir = resolve(process.cwd(), options.outDir);
    const result = cli.runDailyFrameCli(options);
    console.log(cli.formatDailyFrameSummary(result));
  } finally {
    await server.close();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
