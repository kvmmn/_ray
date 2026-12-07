const form = document.getElementById("intake-form");
const statusEl = document.getElementById("intake-status");
const hintEl = document.getElementById("image-hint");
const submitBtn = document.getElementById("intake-submit");
const imageInput = document.getElementById("image");

const previewPanel = document.getElementById("preview-panel");
const previewThumb = document.getElementById("preview-thumb");
const previewMeta = document.getElementById("preview-meta");
const previewSignals = document.getElementById("preview-signals");
const confirmBtn = document.getElementById("preview-confirm");
const discardBtn = document.getElementById("preview-discard");

const queueList = document.getElementById("queue-list");
const queueEmpty = document.getElementById("queue-empty");

let pendingStubId = null;
let queueItems = [];

const ERROR_FA = {
  unauthorized: "وارد نشده‌ای؛ اول رمز آشیانه را بزن.",
  title_required: "عنوان لازم است.",
  title_too_long: "عنوان خیلی بلند است.",
  image_required: "تصویر لازم است.",
  image_type: "این نوع فایل قبول نیست (JPEG، PNG، WebP، GIF، HEIC).",
  image_too_large:
    "حجم تصویر زیاد است (روی Hobby حدود ۴٫۵ مگ؛ هدف معماری ۲۰ مگ).",
  image_corrupt: "تصویر خوانده نشد یا خراب است.",
  image_duplicate: "این تصویر قبلاً فرستاده شده.",
  persist_failed: "ذخیره نشد؛ دوباره تلاش کن.",
  preview_failed: "پیش‌نمایش ساخته نشد؛ دوباره تلاش کن.",
  bad_multipart: "فرم درست نرسید؛ دوباره بفرست.",
  stub_not_found: "پیش‌نمایش پیدا نشد.",
  stub_not_confirmable: "این مورد قابل تأیید نیست.",
  stub_already_queued: "قبلاً در صف است.",
  bad_order: "ترتیب صف نامعتبر است.",
  bad_action: "درخواست نامعتبر است.",
};

const SIGNAL_FA = {
  sharp_edge: "لبه تیز",
  color_warmth: "گرمای رنگ",
  calm_region: "آرامش",
  contrast: "کنتراست",
  texture: "بافت",
  heterogeneity: "ناهمگونی",
};

function showStatus(message, { ok = false } = {}) {
  if (!statusEl) return;
  statusEl.hidden = false;
  statusEl.textContent = message;
  statusEl.dataset.ok = ok ? "1" : "0";
}

function hidePreview() {
  pendingStubId = null;
  previewPanel.hidden = true;
  previewThumb.removeAttribute("src");
  previewSignals.innerHTML = "";
  previewMeta.textContent = "";
}

function showPreview(stub, preview) {
  pendingStubId = stub.id;
  previewPanel.hidden = false;
  previewThumb.src = preview.thumbnailDataUrl || "";
  previewThumb.alt = stub.title || "";
  previewMeta.textContent = `${stub.title} · ${stub.slug} · ${stub.surface?.width || "?"}×${stub.surface?.height || "?"}`;
  previewSignals.innerHTML = "";
  for (const [key, intensity] of Object.entries(preview.signals || {})) {
    const rule = preview.rules?.[key];
    const li = document.createElement("li");
    const pct = Math.round((intensity || 0) * 100);
    li.textContent = `${SIGNAL_FA[key] || key}: ${pct}% → ${rule?.name || "—"}`;
    previewSignals.appendChild(li);
  }
}

function renderQueue(queue) {
  queueItems = queue?.items || [];
  queueList.innerHTML = "";
  queueEmpty.hidden = queueItems.length > 0;
  queueItems.forEach((item, index) => {
    const li = document.createElement("li");
    li.className = "queue-item";
    li.dataset.id = item.stubId;

    const label = document.createElement("div");
    label.className = "queue-label";
    label.textContent = `${index + 1}. ${item.title} · ${item.slug}`;

    const actions = document.createElement("div");
    actions.className = "queue-actions";

    const up = document.createElement("button");
    up.type = "button";
    up.textContent = "↑";
    up.disabled = index === 0;
    up.addEventListener("click", () => moveQueueItem(index, -1));

    const down = document.createElement("button");
    down.type = "button";
    down.textContent = "↓";
    down.disabled = index === queueItems.length - 1;
    down.addEventListener("click", () => moveQueueItem(index, 1));

    actions.append(up, down);
    li.append(label, actions);
    queueList.appendChild(li);
  });
}

async function refreshQueue() {
  try {
    const res = await fetch("/api/queue");
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.ok) renderQueue(data.queue);
  } catch {
    /* ignore soft load errors */
  }
}

async function moveQueueItem(index, delta) {
  const next = [...queueItems];
  const target = index + delta;
  if (target < 0 || target >= next.length) return;
  const tmp = next[index];
  next[index] = next[target];
  next[target] = tmp;
  const orderedIds = next.map((i) => i.stubId);
  const res = await fetch("/api/queue", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "reorder", orderedIds }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) {
    showStatus(ERROR_FA[data.error] || "ترتیب صف عوض نشد.");
    return;
  }
  renderQueue(data.queue);
}

imageInput?.addEventListener("change", () => {
  const file = imageInput.files?.[0];
  if (!file) {
    hintEl.textContent = "";
    return;
  }
  const mb = (file.size / (1024 * 1024)).toFixed(2);
  hintEl.textContent = `${file.name} · ${mb} مگ`;
});

form?.addEventListener("submit", async (event) => {
  event.preventDefault();
  showStatus("");
  statusEl.hidden = true;
  hidePreview();

  const title = new FormData(form).get("title");
  const file = imageInput?.files?.[0];
  if (!title || !String(title).trim()) {
    showStatus(ERROR_FA.title_required);
    return;
  }
  if (!file) {
    showStatus("یک تصویر از گالری انتخاب کن.");
    return;
  }

  const body = new FormData();
  body.set("title", String(title).trim());
  body.set("image", file, file.name);

  submitBtn.disabled = true;
  try {
    const res = await fetch("/api/intake", { method: "POST", body });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      showStatus(ERROR_FA[data.error] || "ارسال نشد.");
      return;
    }
    showStatus("پیش‌نمایش آماده — تأیید کن تا به صف برود.", { ok: true });
    showPreview(data.stub, data.preview);
    form.reset();
    hintEl.textContent = "";
  } catch {
    showStatus("ارتباط قطع شد؛ دوباره تلاش کن.");
  } finally {
    submitBtn.disabled = false;
  }
});

confirmBtn?.addEventListener("click", async () => {
  if (!pendingStubId) return;
  confirmBtn.disabled = true;
  discardBtn.disabled = true;
  try {
    const res = await fetch("/api/queue", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "confirm", stubId: pendingStubId }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      showStatus(ERROR_FA[data.error] || "تأیید نشد.");
      return;
    }
    showStatus(`رسید · در صف · ${data.stub?.slug || ""}`, { ok: true });
    hidePreview();
    renderQueue(data.queue);
  } catch {
    showStatus("ارتباط قطع شد؛ دوباره تلاش کن.");
  } finally {
    confirmBtn.disabled = false;
    discardBtn.disabled = false;
  }
});

discardBtn?.addEventListener("click", async () => {
  if (!pendingStubId) {
    hidePreview();
    return;
  }
  confirmBtn.disabled = true;
  discardBtn.disabled = true;
  try {
    const res = await fetch("/api/queue", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "discard", stubId: pendingStubId }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      showStatus(ERROR_FA[data.error] || "رد نشد.");
      return;
    }
    showStatus("پیش‌نمایش رد شد.");
    hidePreview();
  } catch {
    showStatus("ارتباط قطع شد؛ دوباره تلاش کن.");
  } finally {
    confirmBtn.disabled = false;
    discardBtn.disabled = false;
  }
});

refreshQueue();
