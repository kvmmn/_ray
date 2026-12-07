<div dir="rtl">

# ضربان mock (P5-3)

## زنجیره

```
START → orchestrator → turn_guide → surveyor → translator → interaction → self → END
```

| گره | کار در P5-3 |
| --- | --- |
| orchestrator | اگر Turn نباشد، از سر صف دنیا وارد می‌شود |
| turn_guide | **P5-4:** ماندن/ترک با تازگی و سقف هفته — [`turn-guide.md`](turn-guide.md) |
| surveyor | stub (SignalMap هنوز روی LifeState نیست) |
| translator | stub؛ perturbation از `mediumId` ساخته می‌شود |
| interaction | `createMockEngine` + `applyGeneShiftsToGenome` |
| self | یک `step` با RNG سیدشده روی Body |

بدون شبکه و بدون GPU. خروجی قطعی است.

## API

- `createHeartbeatGraph` / `createLifeGraph` (alias)
- `runHeartbeat(seed, { checkpointer?, threadId? })`
- گراف خالی P5-1: `createEmptyLifeGraph` / `runEmptyLifeGraph`

```bash
npm test -- src/nest/heartbeat.test.ts
```

</div>
