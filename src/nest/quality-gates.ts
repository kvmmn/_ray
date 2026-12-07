import { existsSync, readFileSync, unlinkSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { genomeDistance, LARGE_GENOME_DISTANCE_THRESHOLD } from "../genome/distance";
import { evaluateOuterGate } from "../genome/nca-evolve";
import { NCA_COLS, NCA_ROWS } from "../genome/nca";
import type { Genome } from "../genome/types";
import { unknownGenes } from "../genome/vocab";
import {
  DEFAULT_VIDEO_SECONDS,
  meanLuma,
  MIN_MEAN_LUMA,
  probeDurationSeconds,
} from "../render/daily-video";
import type { Body } from "../self/types";
import { decodePng } from "../world/png";
import { parseLifeState } from "./state";
import type { LifeState } from "./types";

/** Mock-day gene band (full CellGemma sentence is 100–200; mock starter is short). */
export const MOCK_GENE_COUNT_BAND: readonly [number, number] = [1, 200];

export type GateCheck = {
  id: string;
  ok: boolean;
  /** Soft finding — does not fail the day by itself. */
  warning?: boolean;
  detail: string;
};

export type QualityGateReport = {
  ok: boolean;
  at: string;
  checks: GateCheck[];
  unpublished: string[];
};

export type QualityGateInput = {
  body: Body;
  genome: Genome;
  previousGenome?: Genome | null;
  /** Directory with YYYY-MM-DD.png / .mp4 (+ latest.*). */
  framesDir?: string;
  date?: string;
  expectedVideoSeconds?: number;
  geneCountBand?: readonly [number, number];
  /** Mean luma floor for still PNG (default MIN_MEAN_LUMA). */
  minStillLuma?: number;
};

function inUnit(value: number): boolean {
  return Number.isFinite(value) && value >= 0 && value <= 1;
}

export function checkBody(body: Body): GateCheck[] {
  const checks: GateCheck[] = [];
  const unitKeys: (keyof Body)[] = [
    "vitality",
    "warmth",
    "tension",
    "curiosity",
    "coherence",
    "x",
    "y",
  ];
  for (const key of unitKeys) {
    const value = body[key] as number;
    checks.push({
      id: `body.${key}`,
      ok: inUnit(value),
      detail: inUnit(value)
        ? `${key}=${value}`
        : `${key} out of [0,1]: ${value}`,
    });
  }
  checks.push({
    id: "body.vitality_coherence_finite",
    ok: Number.isFinite(body.vitality) && Number.isFinite(body.coherence),
    detail: `vitality=${body.vitality} coherence=${body.coherence}`,
  });
  checks.push({
    id: "body.scale",
    ok: Number.isFinite(body.scale) && body.scale > 0,
    detail: `scale=${body.scale}`,
  });
  checks.push({
    id: "body.form",
    ok: Array.isArray(body.form) && body.form.length === 12,
    detail: `form.length=${body.form?.length ?? "missing"}`,
  });
  return checks;
}

export function checkInnerStrand(
  genome: Genome,
  band: readonly [number, number] = MOCK_GENE_COUNT_BAND,
): GateCheck[] {
  const genes = genome.inner.genes;
  const unknown = unknownGenes(genes);
  const [min, max] = band;
  const lenOk = genes.length >= min && genes.length <= max;
  return [
    {
      id: "inner.vocab",
      ok: unknown.length === 0,
      detail:
        unknown.length === 0
          ? `all ${genes.length} genes known`
          : `unknown genes: ${unknown.slice(0, 8).join(",")}${unknown.length > 8 ? "…" : ""}`,
    },
    {
      id: "inner.length",
      ok: lenOk,
      detail: `geneCount=${genes.length} band=[${min},${max}]`,
    },
  ];
}

export function checkOuterStrand(genome: Genome): GateCheck[] {
  const [rows, cols] = genome.outer.shape;
  if (rows < NCA_ROWS || cols < NCA_COLS) {
    return [
      {
        id: "outer.gate",
        ok: true,
        warning: true,
        detail: `stub outer ${rows}x${cols} — full NCA gate skipped`,
      },
    ];
  }
  const gate = evaluateOuterGate(genome.outer);
  return [
    {
      id: "outer.gate",
      ok: gate.ok,
      detail: `reason=${gate.reason} aliveMass=${gate.aliveMass.toFixed(3)} meanForm=${gate.meanForm.toFixed(3)}`,
    },
  ];
}

export function checkGenomeDistance(
  genome: Genome,
  previous: Genome | null | undefined,
): GateCheck[] {
  if (!previous) {
    return [
      {
        id: "genome.distance",
        ok: true,
        warning: true,
        detail: "no previous genome to compare",
      },
    ];
  }
  const dist = genomeDistance(previous, genome);
  return [
    {
      id: "genome.distance",
      ok: true,
      warning: dist.large,
      detail: `combined=${dist.combined.toFixed(4)} large=${dist.large} (threshold=${LARGE_GENOME_DISTANCE_THRESHOLD})`,
    },
  ];
}

export function checkStill(
  framesDir: string,
  date: string,
  minLuma: number,
): GateCheck[] {
  const path = join(framesDir, `${date}.png`);
  if (!existsSync(path)) {
    return [{ id: "still.exists", ok: false, detail: `missing ${path}` }];
  }
  const decoded = decodePng(new Uint8Array(readFileSync(path)));
  const luma = meanLuma(decoded.data);
  return [
    { id: "still.exists", ok: true, detail: path },
    {
      id: "still.luma",
      ok: luma >= minLuma,
      detail: `meanLuma=${luma.toFixed(2)} min=${minLuma}`,
    },
  ];
}

export function checkVideo(
  framesDir: string,
  date: string,
  expectedSeconds: number,
): GateCheck[] {
  const path = join(framesDir, `${date}.mp4`);
  if (!existsSync(path)) {
    return [{ id: "video.exists", ok: false, detail: `missing ${path}` }];
  }
  let duration = 0;
  try {
    duration = probeDurationSeconds(path);
  } catch (err) {
    return [
      {
        id: "video.probe",
        ok: false,
        detail: err instanceof Error ? err.message : String(err),
      },
    ];
  }
  const near =
    Math.abs(duration - expectedSeconds) <= Math.max(0.5, expectedSeconds * 0.2);
  return [
    { id: "video.exists", ok: true, detail: path },
    {
      id: "video.duration",
      ok: near,
      detail: `duration=${duration.toFixed(3)}s expected≈${expectedSeconds}s`,
    },
  ];
}

/** Run daily quality gates (architecture §۴ rows with available data). */
export function runQualityGates(input: QualityGateInput): QualityGateReport {
  const checks: GateCheck[] = [];
  checks.push(...checkBody(input.body));
  checks.push(
    ...checkInnerStrand(input.genome, input.geneCountBand ?? MOCK_GENE_COUNT_BAND),
  );
  checks.push(...checkOuterStrand(input.genome));
  checks.push(...checkGenomeDistance(input.genome, input.previousGenome));

  const date = input.date ?? new Date().toISOString().slice(0, 10);
  const minLuma = input.minStillLuma ?? MIN_MEAN_LUMA;
  if (input.framesDir) {
    checks.push(...checkStill(input.framesDir, date, minLuma));
    checks.push(
      ...checkVideo(
        input.framesDir,
        date,
        input.expectedVideoSeconds ?? DEFAULT_VIDEO_SECONDS,
      ),
    );
  }

  const ok = checks.every((c) => c.ok);
  return {
    ok,
    at: new Date().toISOString(),
    checks,
    unpublished: [],
  };
}

export function runQualityGatesFromLifeState(
  state: LifeState,
  options: Omit<QualityGateInput, "body" | "genome"> = {},
): QualityGateReport {
  return runQualityGates({
    body: state.body,
    genome: state.genome,
    ...options,
  });
}

/** Remove dated/latest still+video so a failed day does not publish media. */
export function unpublishDailyMedia(
  framesDir: string,
  date: string,
): string[] {
  const names = [
    `${date}.png`,
    `${date}.mp4`,
    "latest.png",
    "latest.mp4",
  ];
  const removed: string[] = [];
  for (const name of names) {
    const path = join(framesDir, name);
    if (existsSync(path)) {
      unlinkSync(path);
      removed.push(path);
    }
  }
  return removed;
}

export function writeGateReport(
  report: QualityGateReport,
  reportPath: string,
): void {
  mkdirSync(dirname(reportPath), { recursive: true });
  writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`);
}

export function loadLifeStateFile(path: string): LifeState {
  const bytes = readFileSync(path);
  const raw = new TextDecoder("utf-8").decode(bytes);
  return parseLifeState(raw);
}
