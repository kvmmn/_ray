const form = document.getElementById("intake-form");
const statusEl = document.getElementById("intake-status");
const hintEl = document.getElementById("image-hint");
const submitBtn = document.getElementById("intake-submit");
const imageInput = document.getElementById("image");

function showStatus(message, { ok = false } = {}) {
  if (!statusEl) return;
  statusEl.hidden = false;
  statusEl.textContent = message;
  statusEl.dataset.ok = ok ? "1" : "0";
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

  const title = new FormData(form).get("title");
  const file = imageInput?.files?.[0];
  if (!title || !String(title).trim()) {
    showStatus("عنوان لازم است.");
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
      const map = {
        unauthorized: "وارد نشده‌ای؛ اول رمز آشیانه را بزن.",
        title_required: "عنوان لازم است.",
        title_too_long: "عنوان خیلی بلند است.",
        image_required: "تصویر لازم است (فقط فایل تصویر).",
        image_too_large: "حجم تصویر زیاد است (حداکثر حدود ۴ مگ).",
        persist_failed: "ذخیره نشد؛ دوباره تلاش کن.",
      };
      showStatus(map[data.error] || "ارسال نشد.");
      return;
    }
    showStatus(`رسید · ${data.stub?.slug || data.stub?.id || ""}`, { ok: true });
    form.reset();
    hintEl.textContent = "";
  } catch {
    showStatus("ارتباط قطع شد؛ دوباره تلاش کن.");
  } finally {
    submitBtn.disabled = false;
  }
});
