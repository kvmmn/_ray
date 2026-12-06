import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const goldenDir = resolve(root, "src", "self", "golden");

async function main() {
  const args = new Set(process.argv.slice(2));
  const allowed = args.has("--update") || process.env.UPDATE_GOLDEN === "1";

  if (!allowed) {
    console.error(
      "Refusing to overwrite golden reference PNGs without --update or UPDATE_GOLDEN=1.",
    );
    console.error("Usage: UPDATE_GOLDEN=1 node scripts/update-golden.mjs");
    console.error("   or: node scripts/update-golden.mjs --update");
    process.exitCode = 1;
    return;
  }

  const server = await createServer({
    root,
    configFile: false,
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
    logLevel: "error",
    optimizeDeps: { noDiscovery: true },
  });

  try {
    const mod = await server.ssrLoadModule("/src/self/golden/scenarios.ts");
    mkdirSync(goldenDir, { recursive: true });

    for (const scenario of mod.GOLDEN_SCENARIOS) {
      const { state, png } = mod.renderGoldenScenario(scenario);
      const outPath = resolve(goldenDir, scenario.filename);
      writeFileSync(outPath, png);
      const tendencies = state.membrane
        .list()
        .map((t) => t.id)
        .join(",");
      console.log(
        `[golden] updated ${scenario.filename} (${scenario.width}x${scenario.height}, ${png.length} bytes, steps=${scenario.steps}, tendencies=[${tendencies}])`,
      );
    }
  } finally {
    await server.close();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exitCode = 1;
});
