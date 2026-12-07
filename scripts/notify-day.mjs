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
    const cli = await server.ssrLoadModule("/src/nest/notify-cli.ts");
    const options = cli.parseNotifyArgs(process.argv.slice(2));

    if (options.help) {
      console.log(cli.NOTIFY_USAGE);
      return;
    }

    options.lifeDir = resolve(process.cwd(), options.lifeDir);
    const result = await cli.runNotifyCli(options);
    if (options.dryRun) {
      process.stdout.write(result.body);
    }
    console.log(cli.formatNotifySummary(result));
  } finally {
    await server.close();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
