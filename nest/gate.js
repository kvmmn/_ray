const form = document.getElementById("gate-form");
const errorEl = document.getElementById("gate-error");

function showError(message) {
  if (!errorEl) return;
  errorEl.hidden = false;
  errorEl.textContent = message;
}

form?.addEventListener("submit", async (event) => {
  event.preventDefault();
  showError("");
  errorEl.hidden = true;
  const password = new FormData(form).get("password");
  try {
    const res = await fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      if (data.error === "gate_not_configured") {
        showError("رمز هنوز در Vercel Env تنظیم نشده (NEST_PASSWORD).");
      } else {
        showError("رمز نادرست است.");
      }
      return;
    }
    const next = new URLSearchParams(location.search).get("next") || "/home";
    location.assign(next);
  } catch {
    showError("ارتباط قطع شد؛ دوباره تلاش کن.");
  }
});
