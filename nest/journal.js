const dateSelect = document.getElementById("journal-date");
const statusEl = document.getElementById("journal-status");
const bodyEl = document.getElementById("journal-body");
const sourceEl = document.getElementById("journal-source");

function setStatus(text) {
  statusEl.textContent = text;
}

async function loadSummary() {
  const res = await fetch("/api/life?kind=summary");
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) {
    setStatus(
      data.error === "unauthorized"
        ? "وارد نشده‌ای؛ اول رمز آشیانه را بزن."
        : "فهرست دفترچه خوانده نشد.",
    );
    return null;
  }
  return data;
}

async function loadJournal(date) {
  setStatus("در حال خواندن…");
  bodyEl.hidden = true;
  sourceEl.hidden = true;
  const res = await fetch(`/api/life?kind=journal&date=${encodeURIComponent(date)}`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) {
    setStatus(
      data.error === "journal_missing"
        ? "برای این روز صفحه‌ای نیست."
        : "خواندن دفترچه شکست خورد.",
    );
    return;
  }
  bodyEl.innerHTML = data.html || "";
  bodyEl.hidden = false;
  sourceEl.hidden = false;
  sourceEl.innerHTML = data.sourceUrl
    ? `منبع: <a href="${data.sourceUrl}" rel="noopener noreferrer">شاخه‌ی life</a>`
    : "";
  setStatus(date);
}

dateSelect?.addEventListener("change", () => {
  if (dateSelect.value) loadJournal(dateSelect.value);
});

(async () => {
  try {
    const summary = await loadSummary();
    if (!summary) return;
    const dates = summary.journals?.dates || [];
    dateSelect.innerHTML = "";
    if (!dates.length) {
      setStatus("هنوز صفحه‌ای در journal روی شاخه‌ی life نیست.");
      dateSelect.disabled = true;
      return;
    }
    for (const d of dates) {
      const opt = document.createElement("option");
      opt.value = d;
      opt.textContent = d;
      dateSelect.appendChild(opt);
    }
    const initial =
      new URLSearchParams(location.search).get("date") ||
      summary.journals.latest ||
      dates[0];
    dateSelect.value = initial;
    await loadJournal(initial);
  } catch {
    setStatus("ارتباط قطع شد.");
  }
})();
