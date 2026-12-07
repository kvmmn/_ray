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
    const cli = await server.ssrLoadModule("/src/nest/trial-7d-cli.ts");
    const options = cli.parseTrial7dArgs(process.argv.slice(2));

    if (options.help) {
      console.log(cli.TRIAL_7D_USAGE);
      return;
    }

    options.trialDir = resolve(process.cwd(), options.trialDir);
    const report = await cli.runTrial7dCli(options);
    console.log(cli.formatTrialSummary(report));
    if (!report.ok) process.exitCode = 1;
  } finally {
    await server.close();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
