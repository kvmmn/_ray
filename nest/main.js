/** Nest home — P8-2 + P10-3 ops panel. Requires session cookie from /api/login. */
document.documentElement.dataset.nest = "alive";

document.getElementById("logout-form")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  await fetch("/api/logout", { method: "POST" });
  location.assign("/");
});

function row(dl, label, value) {
  const dt = document.createElement("dt");
  dt.textContent = label;
  const dd = document.createElement("dd");
  dd.textContent = value;
  dl.append(dt, dd);
}

function linkItem(ul, href, label, external = false) {
  const li = document.createElement("li");
  const a = document.createElement("a");
  a.href = href;
  a.textContent = label;
  if (external) {
    a.rel = "noopener noreferrer";
    a.target = "_blank";
  }
  li.appendChild(a);
  ul.appendChild(li);
}

(async () => {
  const pulseText = document.getElementById("nest-pulse-text");
  const panel = document.getElementById("ops-panel");
  const grid = document.getElementById("ops-grid");
  const links = document.getElementById("ops-links");
  const note = document.getElementById("ops-note");
  if (!pulseText || !panel || !grid || !links || !note) return;

  try {
    const res = await fetch("/api/status");
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      pulseText.textContent =
        data.error === "unauthorized"
          ? "nest · نیاز به ورود"
          : "nest · وضعیت خوانده نشد";
      return;
    }

    const latest =
      data.life?.journals?.latest || data.life?.media?.latestDate || null;
    pulseText.textContent = data.dayRecorded
      ? `nest alive · امروز ثبت شد (${data.utcToday})`
      : latest
        ? `nest alive · آخرین روز ${latest}`
        : "nest alive · منتظر روز ۱ روی life";

    panel.hidden = false;
    row(grid, "امروز (UTC)", data.utcToday || "—");
    row(grid, "ثبت امروز", data.dayRecorded ? "بله" : "هنوز نه");
    row(grid, "آخرین دفترچه", data.life?.journals?.latest || "—");
    row(grid, "آخرین رسانه", data.life?.media?.latestDate || "—");
    row(grid, "رویدادها", data.life?.hasEvents ? "هست" : "خالی");
    row(
      grid,
      "ورود Nest",
      data.env?.nestConfigured ? "پیکربندی شده" : "NEST_PASSWORD نیست",
    );
    row(
      grid,
      "نگهبان",
      data.env?.guardianConfigured
        ? "آماده"
        : "GITHUB_TOKEN ناقص",
    );

    const missing = data.env?.missingRequired || [];
    if (missing.length) {
      note.textContent = `Env ناقص روی Vercel: ${missing.join(", ")} — در Settings → Environment Variables بگذار و Redeploy کن.`;
    } else if (data.env?.cronSecretOnThisRoute === false) {
      note.textContent =
        "Envهای Nest ست شده‌اند. CRON_SECRET روی مسیر Cron نگهبان است (این پنل لزوماً نمی‌بیندش) — اگر در Vercel گذاشته‌ای درست است.";
    } else {
      note.textContent = "Envهای لازم Nest ست شده‌اند (مقدار نشان داده نمی‌شود).";
    }
    if (data.links?.journal) linkItem(links, data.links.journal, "دفترچه");
    if (data.links?.video) linkItem(links, data.links.video, "ویدیو");
    if (data.links?.lifeTree)
      linkItem(links, data.links.lifeTree, "شاخه‌ی life", true);
    if (data.links?.lifeActions)
      linkItem(links, data.links.lifeActions, "Actions · Life", true);
    if (data.links?.vercelProject)
      linkItem(links, data.links.vercelProject, "Vercel · ray-nest", true);
    if (data.links?.dailyIssueSearch)
      linkItem(links, data.links.dailyIssueSearch, "Issue روزانه", true);
  } catch {
    pulseText.textContent = "nest · ارتباط قطع شد";
  }
})();
