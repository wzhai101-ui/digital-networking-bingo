(function () {
  const api = window.bingoApi;
  const config = window.BINGO_CONFIG;
  let event = null;
  let refreshTimer = null;

  const joinUrl = config.JOIN_URL || new URL("index.html", window.location.href).href;
  document.getElementById("join-url").textContent = joinUrl;

  if (window.QRCode) {
    new window.QRCode(document.getElementById("qr-code"), {
      text: joinUrl,
      width: 300,
      height: 300,
      colorDark: "#29104f",
      colorLight: "#ffffff",
      correctLevel: window.QRCode.CorrectLevel.M,
    });
  } else {
    document.getElementById("qr-code").textContent = "QR library unavailable. Use the URL below.";
  }

  function formatTime(seconds) {
    const safeSeconds = Math.max(0, seconds);
    const minutes = Math.floor(safeSeconds / 60);
    const remainder = safeSeconds % 60;
    return `${String(minutes).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`;
  }

  function updateTimer() {
    const timer = document.getElementById("timer");
    const caption = document.getElementById("timer-caption");
    if (!event?.starts_at || event.status !== "playing") {
      timer.textContent = formatTime(event?.duration_seconds || 480);
      caption.textContent = event?.status === "finished" ? "Time is up — celebrate the connections!" : "Waiting for the facilitator to start";
      return;
    }
    const elapsed = Math.floor((Date.now() - new Date(event.starts_at).getTime()) / 1000);
    const remaining = Math.max(0, event.duration_seconds - elapsed);
    timer.textContent = formatTime(remaining);
    caption.textContent = remaining > 0 ? "Keep connecting — complete any line!" : "Time is up — celebrate the connections!";
  }

  function renderEvent() {
    const status = document.getElementById("host-status");
    status.textContent = event.status.charAt(0).toUpperCase() + event.status.slice(1);
    updateTimer();
  }

  async function refresh() {
    try {
      const [eventData, stats] = await Promise.all([api.getEvent(), api.getStats()]);
      event = eventData;
      renderEvent();
      document.getElementById("player-count").textContent = stats.player_count || 0;
      document.getElementById("connection-count").textContent = stats.completed_squares || 0;
      document.getElementById("bingo-count").textContent = stats.bingo_count || 0;
      document.getElementById("host-message").textContent = api.isConfigured
        ? "Live totals refresh every two seconds."
        : "Demo mode: open participant and host pages in this browser to preview.";
    } catch (error) {
      document.getElementById("host-message").textContent = error.message;
    }
  }

  refresh();
  refreshTimer = setInterval(refresh, 2000);
  setInterval(updateTimer, 250);
  window.addEventListener("beforeunload", () => clearInterval(refreshTimer));
})();
