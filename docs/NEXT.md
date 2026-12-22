# Next: Wave 2 — Perception/Agency (R2-1/R2-2), Survival Physics (R3-2), & High-Res Cinema Wiring (R4-2)

**Phase:** 11 (Live Architecture Refactor — Wave R2/R3/R4)  ·  **Depends on:** R1-1, R1-2, R3-1, R3-3, R4-1, R5-0

## Completed in Wave 1 (2026-12-22)

- `R0-1`: Architecture RFC (`docs/architecture/08-live-refactor-rfc.md`) + `tools/probe_cellgemma_prompts.py`
- `R5-0`: Vercel `ray-nest` previews disabled, Node pinned to `22.x`, `nest/vercel.json` `git.deploymentEnabled: { life: false }`, guardian checks yesterday UTC (`32/32` Nest tests pass)
- `R1-1` + `R1-2`: Real daily continuity (`--state-in`, `--state-out`, `FileEntryCheckpointStore`), calendar-day vs. intraday-beat separation, real ISO `enteredAt`, real 190-gene fibroblast + 32×32 NCA birth state, `berlinDateStamp()` (`70/70` `src/nest/` tests pass)
- `R3-1` + `R3-3`: Pathway-complete HGNC family bridge (`1,294` genes, `12/16` real CellGemma Stage-1 hits, `birthBody()` max error `0.0666` ≤ `0.08`) + target-coupled NCA evolution (`roughness +0.446`, `compactness -0.274`, `eccentricity +0.323` stressed vs. calm; `60/60` genome tests pass)
- `R4-1`: C++20 physical organism renderer `engine/bin/ray-organism` (bicubic NCA gel body, refraction, chromatic dispersion, contact shadow, bioluminescent coral ridge lighting, gene-program organelles, directed sensory pseudopodia, ~420–490ms per `1920×1070` frame, world golden check `mae=0.0000`)
- Partial `R4-4`: Fixed `inspectLifeArtifacts()` `quietDay` date-scoping bug in `src/nest/notify.ts` and surfaced Langfuse span failures in `src/nest/contact-metrics.ts`

## Next Tasks (Parallelizable)

1. **`R2-1` + `R2-2` (Perception & Spatial Agency):** Wire `surveyWorld()` + `partitionNiches()` into `surveyorNode`, track `Turn.visited` self-interference in `computeNovelty()`, steer Ray toward signals based on curiosity/vitality/tension/epigenome, and write `events/YYYY-MM-DD.trace.json` (`DailyBeatRecord[]`).
2. **`R3-2` + `R3-4` (Real Survival/Death Physics & Live Epigenome):** Drive body traits from `bridgeBody()` set-points + metabolic movement cost + acute signal contact shocks + calm recovery so real death (`vitality <= 0` or `coherence <= 0`) occurs organically and rolls back from `FileEntryCheckpointStore`. Write end-of-turn epigenome marks in `TurnGuide`.
3. **`R4-2` (High-Res Daily Frame & 24fps Motion Video):** Wire `daily-frame` (up to `1920px`) and `daily-video` (`6s`, `24fps`, H.264) to invoke `engine/bin/ray-organism` with real `life-state.json`, evolved `ncaGrid`, `programScores`, `signals`, and `events/YYYY-MM-DD.trace.json` trajectory!
4. **`R2-3` + `R2-4` (Translator + Live CellGemma):** Lock prompt lexicon after running `R0-2` with `HF_TOKEN`, wire `buildMediumRules()` + epigenome modulation into `translatorNode`, and connect `createCellGemmaEngine()` in `runDay()` with daily ZeroGPU budget + honest quiet-day fallback.
5. **`R4-3` + `R4-4` + `R5-1..R5-4`:** Rich Observer + mandatory `--factcheck`, `events/metrics.jsonl` + weekly auto-sheet, Nest git-native queue sync to `life` + live `/home` observability dashboard, strict `quality-gates` (`--strict` + `--previous-state` + `--previous-frame`), rewrite `life.yml`, multi-day trial & True Day 1 birth.

## Acceptance

```bash
npm run build
npm test
npm --prefix nest test
make -C engine
python3 tools/check_golden.py
```
