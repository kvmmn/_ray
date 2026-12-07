/** Nest home — P8-2. Requires session cookie from /api/login. */
document.documentElement.dataset.nest = "alive";

document.getElementById("logout-form")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  await fetch("/api/logout", { method: "POST" });
  location.assign("/");
});
