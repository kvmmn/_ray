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
      "/src/agents/observer/factcheck-cli.ts",
    );
    const options = cli.parseFactcheckArgs(process.argv.slice(2));

    if (options.help) {
      console.log(cli.FACTCHECK_USAGE);
      return;
    }

    options.archiveDir = resolve(process.cwd(), options.archiveDir);
    if (options.pagePath) {
      options.pagePath = resolve(process.cwd(), options.pagePath);
    }

    const report = cli.runFactcheckCli(options);
    console.log(cli.formatFactCheckReport(report));
    if (!report.ok) process.exitCode = 1;
  } finally {
    await server.close();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
