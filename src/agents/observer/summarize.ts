import type { ArchiveEvent } from "../../archive/types";
import type { DayBrief } from "./types";

/** Keep events whose `at` falls on the UTC calendar day. */
export function eventsForDate(
  events: ArchiveEvent[],
  date: string,
): ArchiveEvent[] {
  return events.filter((e) => e.at.slice(0, 10) === date);
}

function bump(
  kinds: Partial<Record<ArchiveEvent["kind"], number>>,
  kind: ArchiveEvent["kind"],
): void {
  kinds[kind] = (kinds[kind] ?? 0) + 1;
}

/** Build a day brief from archive events (fact layer for P7-2). */
export function summarizeDay(
  date: string,
  events: ArchiveEvent[],
): DayBrief {
  const dayEvents = eventsForDate(events, date);
  const kinds: DayBrief["kinds"] = {};
  const mediumSet = new Set<string>();
  const highlights: string[] = [];
  let deaths = 0;
  let contacts = 0;
  let geneShifts = 0;
  let quietDays = 0;
  let heartbeats = 0;

  for (const event of dayEvents) {
    bump(kinds, event.kind);
    switch (event.kind) {
      case "heartbeat": {
        heartbeats += 1;
        if (event.mediumId) mediumSet.add(event.mediumId);
        deaths = Math.max(deaths, event.deaths);
        break;
      }
      case "turn_enter": {
        mediumSet.add(event.mediumId);
        highlights.push(`ورود به medium \`${event.mediumId}\` (روز ${event.day})`);
        break;
      }
      case "turn_leave": {
        mediumSet.add(event.mediumId);
        highlights.push(
          `خروج از \`${event.mediumId}\`${event.reason ? ` — ${event.reason}` : ""}`,
        );
        break;
      }
      case "contact": {
        contacts += 1;
        mediumSet.add(event.mediumId);
        highlights.push(
          `تماس: ${event.perturbation} @ ${event.intensity.toFixed(2)}`,
        );
        break;
      }
      case "gene_shift": {
        geneShifts += 1;
        const head = event.genes.slice(0, 5).join(" ");
        highlights.push(`جابه‌جایی ژن: ${head}${event.genes.length > 5 ? " …" : ""}`);
        break;
      }
      case "death": {
        deaths = Math.max(deaths, event.deaths);
        highlights.push(
          `مرگ #${event.deaths} (${event.cause}) → ${event.rollback}`,
        );
        break;
      }
      case "quiet_day": {
        quietDays += 1;
        if (event.mediumId) mediumSet.add(event.mediumId);
        highlights.push(
          `روز آرام: ${event.reason}${event.detail ? ` — ${event.detail}` : ""}`,
        );
        break;
      }
      default:
        break;
    }
  }

  return {
    date,
    eventCount: dayEvents.length,
    kinds,
    mediumIds: [...mediumSet],
    deaths,
    contacts,
    geneShifts,
    quietDays,
    heartbeats,
    highlights: highlights.slice(0, 24),
  };
}
