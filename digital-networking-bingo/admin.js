(function () {
  const api = window.bingoApi;
  const status = document.getElementById("admin-status");
  const message = document.getElementById("admin-message");

  async function refreshStatus() {
    try {
      const event = await api.getEvent();
      status.textContent = event.status.charAt(0).toUpperCase() + event.status.slice(1);
    } catch (error) {
      status.textContent = "Unavailable";
      message.textContent = error.message;
    }
  }

  document.querySelectorAll("[data-action]").forEach((button) => {
    button.addEventListener("click", async () => {
      const action = button.dataset.action;
      const pin = document.getElementById("admin-pin").value.trim();
      if (api.isConfigured && !pin) {
        message.textContent = "Enter the facilitator PIN.";
        return;
      }
      if (action === "reset" && !window.confirm("Delete all player cards and progress for this event?")) return;

      message.textContent = "Updating…";
      document.querySelectorAll("[data-action]").forEach((item) => { item.disabled = true; });
      try {
        await api.adminAction(pin, action, Number(document.getElementById("duration").value));
        message.textContent = action === "reset" ? "All temporary player data has been cleared." : `Event updated: ${action}.`;
        await refreshStatus();
      } catch (error) {
        message.textContent = error.message;
      } finally {
        document.querySelectorAll("[data-action]").forEach((item) => { item.disabled = false; });
      }
    });
  });

  if (!api.isConfigured) message.textContent = "Demo mode: no PIN is needed and data stays in this browser.";
  refreshStatus();
})();
