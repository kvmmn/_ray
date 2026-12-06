import { mkdirSync, writeFileSync } from "node:fs";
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
    const cli = await server.ssrLoadModule("/src/self/snapshot-cli.ts");
    const options = cli.parseSnapshotArgs(process.argv.slice(2));

    if (options.help) {
      console.log(cli.SNAPSHOT_USAGE);
      return;
    }

    const result = cli.generateSnapshot(options);
    const outFile = resolve(process.cwd(), result.outPath);
    mkdirSync(dirname(outFile), { recursive: true });
    writeFileSync(outFile, result.png);

    console.log(
      `wrote ${outFile} (${result.width}x${result.height}, ${result.png.length} bytes, steps=${result.steps}, seed=${result.seed})`,
    );
  } finally {
    await server.close();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exitCode = 1;
});
