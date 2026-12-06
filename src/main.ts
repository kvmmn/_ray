import "./styles.css";
import { germinate } from "./self/germ";

const canvas = document.querySelector<HTMLCanvasElement>("#field");
const phaseEl = document.querySelector<HTMLElement>("#phase");
const form = document.querySelector<HTMLFormElement>("#signal-form");
const input = document.querySelector<HTMLInputElement>("#signal");
const traceEl = document.querySelector<HTMLUListElement>("#trace");

if (!canvas || !phaseEl || !form || !input || !traceEl) {
  throw new Error("Ray world markup incomplete");
}

function paintTrace(source: string, note: string) {
  const li = document.createElement("li");
  const time = new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  li.innerHTML = `<em>${source}</em> · ${note} <span style="opacity:.45">/ ${time}</span>`;
  traceEl!.prepend(li);
  while (traceEl!.children.length > 24) traceEl!.lastElementChild?.remove();
}

const ray = germinate(canvas);

ray.trace.subscribe((entry) => {
  paintTrace(entry.source, entry.note);
});

// Catch traces that happened during germination
for (const entry of [...ray.trace.list()].reverse()) {
  paintTrace(entry.source, entry.note);
}

ray.pulse.start();

form.addEventListener("submit", (e) => {
  e.preventDefault();
  const text = input.value.trim();
  if (!text) return;
  ray.channel.send("signal", 0.55, text);
  input.value = "";
});

const phaseClock = window.setInterval(() => {
  phaseEl.textContent = ray.phase();
}, 800);

window.addEventListener("beforeunload", () => {
  clearInterval(phaseClock);
  ray.dispose();
});

// Expose for live exploration in the console — your channel, deepened
declare global {
  interface Window {
    ray: typeof ray;
  }
}
window.ray = ray;
