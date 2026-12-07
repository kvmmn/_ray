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
    const cli = await server.ssrLoadModule("/src/nest/weekly-sheet-cli.ts");
    const options = cli.parseWeeklySheetArgs(process.argv.slice(2));

    if (options.help) {
      console.log(cli.WEEKLY_SHEET_USAGE);
      return;
    }

    options.eventsPath = resolve(process.cwd(), options.eventsPath);
    if (options.metricsPath) {
      options.metricsPath = resolve(process.cwd(), options.metricsPath);
    }
    if (options.journalDir) {
      options.journalDir = resolve(process.cwd(), options.journalDir);
    }
    if (options.framesDir) {
      options.framesDir = resolve(process.cwd(), options.framesDir);
    }
    if (options.outPath) {
      options.outPath = resolve(process.cwd(), options.outPath);
    }

    const sheet = await cli.runWeeklySheetCli(options);
    if (!options.outPath) {
      process.stdout.write(sheet.markdown);
    }
    console.error(cli.formatWeeklySheetSummary(sheet));
  } finally {
    await server.close();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
