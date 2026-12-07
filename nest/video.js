const dateSelect = document.getElementById("video-date");
const statusEl = document.getElementById("video-status");
const stillWrap = document.getElementById("still-wrap");
const stillImg = document.getElementById("still-img");
const videoWrap = document.getElementById("video-wrap");
const dayVideo = document.getElementById("day-video");

let summary = null;

function setStatus(text) {
  statusEl.textContent = text;
}

function mediaUrlsFor(date) {
  const repo = summary.repo;
  const branch = summary.branch;
  const base = `https://raw.githubusercontent.com/${repo}/${branch}/frames`;
  const useLatest =
    !date || date === "latest" || date === summary.media?.latestDate;
  return {
    png: useLatest && summary.media?.latestPng
      ? summary.media.latestPng
      : date
        ? `${base}/${date}.png`
        : summary.media?.latestPng,
    mp4: useLatest && summary.media?.latestMp4
      ? summary.media.latestMp4
      : date
        ? `${base}/${date}.mp4`
        : summary.media?.latestMp4,
  };
}

function showMedia(date) {
  const urls = mediaUrlsFor(date);
  let any = false;

  if (urls.png) {
    stillImg.src = urls.png;
    stillImg.onload = () => {
      stillWrap.hidden = false;
    };
    stillImg.onerror = () => {
      stillWrap.hidden = true;
    };
    any = true;
  } else {
    stillWrap.hidden = true;
  }

  if (urls.mp4) {
    dayVideo.src = urls.mp4;
    videoWrap.hidden = false;
    any = true;
  } else {
    dayVideo.removeAttribute("src");
    videoWrap.hidden = true;
  }

  setStatus(
    any
      ? date === "latest"
        ? "آخرین فریم / ویدیو"
        : date
      : "برای این روز رسانه‌ای نیست.",
  );
}

dateSelect?.addEventListener("change", () => {
  showMedia(dateSelect.value);
});

(async () => {
  try {
    const res = await fetch("/api/life?kind=summary");
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      setStatus(
        data.error === "unauthorized"
          ? "وارد نشده‌ای؛ اول رمز آشیانه را بزن."
          : "فهرست رسانه خوانده نشد.",
      );
      return;
    }
    summary = data;
    const dates = data.media?.dates || [];
    dateSelect.innerHTML = "";

    if (data.media?.latestPng || data.media?.latestMp4 || dates.length) {
      const latestOpt = document.createElement("option");
      latestOpt.value = "latest";
      latestOpt.textContent = "آخرین";
      dateSelect.appendChild(latestOpt);
    }

    for (const d of dates) {
      const opt = document.createElement("option");
      opt.value = d;
      opt.textContent = d;
      dateSelect.appendChild(opt);
    }

    if (!dateSelect.options.length) {
      setStatus("هنوز فریم یا ویدیویی در frames روی شاخه‌ی life نیست.");
      dateSelect.disabled = true;
      return;
    }

    const q = new URLSearchParams(location.search).get("date");
    dateSelect.value = q && [...dateSelect.options].some((o) => o.value === q) ? q : "latest";
    showMedia(dateSelect.value);
  } catch {
    setStatus("ارتباط قطع شد.");
  }
})();
