<div dir="rtl">

# ضربان mock (P5-3)

## زنجیره

```
START → orchestrator → turn_guide → surveyor → translator → interaction → self → death_keeper → END
```

| گره | کار |
| --- | --- |
| orchestrator | ورود از صف + اسنپ‌شات ورود (P5-5) |
| turn_guide | **P5-4:** ماندن/ترک — [`turn-guide.md`](turn-guide.md) |
| surveyor | stub (SignalMap هنوز روی LifeState نیست) |
| translator | stub؛ perturbation از `mediumId` ساخته می‌شود |
| interaction | `createMockEngine` + `applyGeneShiftsToGenome` |
| self | یک `step` با RNG سیدشده روی Body |
| death_keeper | **P5-5:** مرگ و rollback — [`death-keeper.md`](death-keeper.md) |

بدون شبکه و بدون GPU. خروجی قطعی است.

## API

- `createHeartbeatGraph` / `createLifeGraph` (alias)
- `runHeartbeat(seed, { checkpointer?, threadId? })`
- گراف خالی P5-1: `createEmptyLifeGraph` / `runEmptyLifeGraph`

```bash
npm test -- src/nest/heartbeat.test.ts
```

</div>
