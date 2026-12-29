const REPO = "kvmmn/_ray";
const BRANCH = "life";
const API_BASE = `https://api.github.com/repos/${REPO}/contents`;
const RAW_BASE = `https://raw.githubusercontent.com/${REPO}/${BRANCH}`;

const el = (id) => document.getElementById(id);

function escapeHtml(text) {
  return String(text || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function parseJournal(md) {
  const modelMatch = md.match(/مدل:\s*`([^`]+)`/);
  const summaryMatch = md.match(/## خلاصه\s+([\s\S]*?)(?:\n## |\n---|$)/);
  const stat = (key) => {
    const m = md.match(new RegExp(`-\\s*${key}:\\s*([^\\n]+)`));
    return m ? m[1].replaceAll("`", "").trim() : "—";
  };
  const highlights = [];
  const hlSection = md.match(/## برجستگی‌ها\s+([\s\S]*?)(?:\n## |\n---|$)/);
  if (hlSection) {
    for (const line of hlSection[1].split("\n")) {
      const t = line.trim();
      if (t.startsWith("- ")) highlights.push(t.slice(2));
    }
  }
  return {
    model: modelMatch ? modelMatch[1] : "—",
    summary: summaryMatch ? summaryMatch[1].trim() : "",
    events: stat("eventCount"),
    heartbeats: stat("heartbeats"),
    contacts: stat("contacts"),
    geneShifts: stat("geneShifts"),
    deaths: stat("deaths"),
    quietDays: stat("quietDays"),
    mediums: stat("mediums"),
    highlights: highlights.slice(0, 6),
  };
}

function setText(id, val) {
  const node = el(id);
  if (node) node.textContent = val;
}

function renderReportCard(date, hasFrame, hasJournal, data) {
  setText("rep-date", date);
  const img = el("rep-img");
  const imgFallback = el("rep-img-fallback");
  if (hasFrame) {
    img.src = `${RAW_BASE}/frames/${date}.png`;
    img.alt = `تصویر ری در روز ${date}`;
    img.hidden = false;
    imgFallback.hidden = true;
  } else {
    img.hidden = true;
    imgFallback.hidden = false;
  }

  const videoLink = el("rep-video-link");
  if (videoLink) {
    videoLink.href = `https://github.com/${REPO}/blob/${BRANCH}/frames/${date}.mp4`;
    videoLink.hidden = !hasFrame;
  }

  const ghLink = el("rep-gh-link");
  if (ghLink) {
    ghLink.href = hasJournal
      ? `https://github.com/${REPO}/blob/${BRANCH}/journal/${date}.md`
      : `https://github.com/${REPO}/tree/${BRANCH}`;
  }

  if (data) {
    setText("rep-model", data.model.includes("gemini") ? `ناظر هوشمند (${data.model})` : `ناظر (${data.model})`);
    setText("rep-summary", data.summary || "خلاصه‌ای برای این روز ثبت نشده است.");
    setText("rep-medium", data.mediums);
    setText("rep-contacts", data.contacts);
    setText("rep-shifts", data.geneShifts);
    setText("rep-deaths", data.deaths);
    setText("rep-beats", data.heartbeats);
    setText("rep-quiet", data.quietDays);

    const hl = el("rep-highlights");
    if (hl) {
      if (data.highlights.length) {
        hl.innerHTML = data.highlights
          .map((h) => `<li>${escapeHtml(h)}</li>`)
          .join("");
        hl.parentElement.hidden = false;
      } else {
        hl.parentElement.hidden = true;
      }
    }
  } else {
    setText("rep-model", hasJournal ? "در حال خواندن…" : "فقط تصویر (بدون دفترچه)");
    setText(
      "rep-summary",
      hasJournal
        ? "در حال دریافت متن دفترچهٔ این روز از شاخهٔ life…"
        : "برای این روز تصویر ری روی شاخهٔ life ثبت شده، اما دفترچهٔ متنی نوشته نشده بود."
    );
    ["rep-medium", "rep-contacts", "rep-shifts", "rep-deaths", "rep-beats", "rep-quiet"].forEach((id) => setText(id, "—"));
    const hl = el("rep-highlights");
    if (hl) hl.parentElement.hidden = true;
  }
}

async function initLifeReport() {
  const statusEl = el("live-status");
  const printBtn = el("print-report-btn");
  if (printBtn) {
    printBtn.addEventListener("click", () => window.print());
  }

  try {
    const [journalsRes, framesRes] = await Promise.all([
      fetch(`${API_BASE}/journal?ref=${BRANCH}`),
      fetch(`${API_BASE}/frames?ref=${BRANCH}`),
    ]);
    if (!journalsRes.ok && !framesRes.ok) throw new Error("github_api_unavailable");

    const journals = journalsRes.ok ? await journalsRes.json() : [];
    const frames = framesRes.ok ? await framesRes.json() : [];

    const journalSet = new Set(
      (Array.isArray(journals) ? journals : [])
        .map((e) => e.name || "")
        .filter((n) => /^\d{4}-\d{2}-\d{2}\.md$/.test(n))
        .map((n) => n.slice(0, 10))
    );
    const frameSet = new Set(
      (Array.isArray(frames) ? frames : [])
        .map((e) => e.name || "")
        .filter((n) => /^\d{4}-\d{2}-\d{2}\.png$/.test(n))
        .map((n) => n.slice(0, 10))
    );

    const allDates = [...new Set([...journalSet, ...frameSet])].sort();
    if (!allDates.length) throw new Error("no_days");

    setText("kpi-life-days", `${allDates.length}`);
    setText("life-count-badge", `${allDates.length} روز ثبت‌شده روی شاخهٔ life`);
    if (statusEl) statusEl.textContent = "متصل به شاخهٔ زندهٔ life";

    // Render activity heatmap strip
    const strip = el("life-strip");
    const select = el("rep-date-select");
    const journalCache = new Map();

    async function selectDay(date) {
      if (select) select.value = date;
      if (strip) {
        strip.querySelectorAll(".day-cell").forEach((b) => {
          b.classList.toggle("active", b.dataset.date === date);
        });
      }
      const hasFrame = frameSet.has(date);
      const hasJournal = journalSet.has(date);
      if (hasJournal && !journalCache.has(date)) {
        renderReportCard(date, hasFrame, true, null);
        try {
          const r = await fetch(`${RAW_BASE}/journal/${date}.md`);
          if (r.ok) {
            const parsed = parseJournal(await r.text());
            journalCache.set(date, parsed);
          }
        } catch {
          // leave fallback copy
        }
      }
      renderReportCard(date, hasFrame, hasJournal, journalCache.get(date) || null);
    }

    if (strip) {
      strip.innerHTML = allDates
        .map((d) => {
          const both = frameSet.has(d) && journalSet.has(d);
          const cls = both ? "both" : frameSet.has(d) ? "frame" : "journal";
          const label = d.slice(5);
          return `<button type="button" class="day-cell ${cls}" data-date="${d}" title="${d}${both ? " · تصویر + دفترچه" : frameSet.has(d) ? " · تصویر" : " · دفترچه"}"><span>${label}</span></button>`;
        })
        .join("");
      strip.addEventListener("click", (ev) => {
        const btn = ev.target.closest(".day-cell");
        if (btn && btn.dataset.date) selectDay(btn.dataset.date);
      });
    }

    if (select) {
      select.innerHTML = [...allDates]
        .reverse()
        .map((d) => `<option value="${d}">${d}${journalSet.has(d) ? " · دفترچه + تصویر" : " · تصویر"}</option>`)
        .join("");
      select.addEventListener("change", () => selectDay(select.value));
    }

    const newestWithJournal = [...allDates].reverse().find((d) => journalSet.has(d));
    await selectDay(newestWithJournal || allDates[allDates.length - 1]);
  } catch {
    if (statusEl) statusEl.textContent = "نمای آفلاین (اطلاعات زنده موقتاً در دسترس نبود)";
    setText("rep-summary", "برای دیدن دفترچه و فریم زندهٔ ری، صفحه را دوباره بارگذاری کن یا مستقیم شاخهٔ life را در گیتهاب ببین.");
  }
}

initLifeReport();
