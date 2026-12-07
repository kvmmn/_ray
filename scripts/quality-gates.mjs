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
    const cli = await server.ssrLoadModule("/src/nest/quality-gates-cli.ts");
    const options = cli.parseQualityGatesArgs(process.argv.slice(2));

    if (options.help) {
      console.log(cli.QUALITY_GATES_USAGE);
      return;
    }

    options.statePath = resolve(process.cwd(), options.statePath);
    if (options.framesDir) {
      options.framesDir = resolve(process.cwd(), options.framesDir);
    }
    if (options.reportPath) {
      options.reportPath = resolve(process.cwd(), options.reportPath);
    }

    const report = cli.runQualityGatesCli(options);
    console.log(cli.formatQualityGatesSummary(report));
    if (!report.ok && !options.allowFail) process.exitCode = 1;
  } finally {
    await server.close();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
