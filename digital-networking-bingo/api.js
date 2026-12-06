(function () {
  const config = window.BINGO_CONFIG;
  const isConfigured = Boolean(config.SUPABASE_URL && config.SUPABASE_ANON_KEY);

  async function rpc(name, body) {
    if (!isConfigured) {
      throw new Error("Shared data is not configured. Add your Supabase URL and anon key in config.js.");
    }

    const response = await fetch(`${config.SUPABASE_URL}/rest/v1/rpc/${name}`, {
      method: "POST",
      headers: {
        apikey: config.SUPABASE_ANON_KEY,
        Authorization: `Bearer ${config.SUPABASE_ANON_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });

    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      const message = payload?.message || payload?.error_description || `Request failed (${response.status})`;
      throw new Error(message);
    }
    return payload;
  }

  function getDemoEvent() {
    const saved = JSON.parse(localStorage.getItem("bingo-demo-event") || "null");
    return {
      title: "Digital Networking Bingo",
      status: saved?.status || "joining",
      starts_at: saved?.starts_at || null,
      duration_seconds: saved?.duration_seconds || 480,
    };
  }

  function getDemoPlayers() {
    return JSON.parse(localStorage.getItem("bingo-demo-players") || "[]");
  }

  function setDemoPlayers(players) {
    localStorage.setItem("bingo-demo-players", JSON.stringify(players));
  }

  window.bingoApi = {
    isConfigured,
    async getEvent() {
      if (!isConfigured) return getDemoEvent();
      const rows = await rpc("get_bingo_event", { p_slug: config.EVENT_SLUG });
      if (!rows?.length) throw new Error("Event not found.");
      return rows[0];
    },
    async getStats() {
      if (!isConfigured) {
        const players = getDemoPlayers();
        return {
          player_count: players.length,
          completed_squares: players.reduce((sum, player) => sum + Object.keys(player.completed || {}).length, 0),
          bingo_count: players.filter((player) => player.is_bingo).length,
        };
      }
      const rows = await rpc("get_bingo_stats", { p_slug: config.EVENT_SLUG });
      return rows?.[0] || { player_count: 0, completed_squares: 0, bingo_count: 0 };
    },
    async join(displayName, card) {
      if (!isConfigured) {
        const player = {
          player_id: crypto.randomUUID(),
          player_token: crypto.randomUUID(),
          display_name: displayName,
          card,
          completed: {},
          is_bingo: false,
        };
        const players = getDemoPlayers();
        players.push(player);
        setDemoPlayers(players);
        return player;
      }
      const rows = await rpc("join_bingo", {
        p_slug: config.EVENT_SLUG,
        p_display_name: displayName,
        p_card: card,
      });
      if (!rows?.length) throw new Error("Unable to join the event.");
      return rows[0];
    },
    async saveProgress(playerId, playerToken, completed) {
      if (!isConfigured) {
        const players = getDemoPlayers();
        const player = players.find((item) => item.player_id === playerId && item.player_token === playerToken);
        if (!player) throw new Error("Your game session could not be found.");
        player.completed = completed;
        player.is_bingo = window.hasBingo(completed);
        setDemoPlayers(players);
        return { is_bingo: player.is_bingo };
      }
      const rows = await rpc("save_bingo_progress", {
        p_player_id: playerId,
        p_player_token: playerToken,
        p_completed: completed,
      });
      if (!rows?.length) throw new Error("Unable to save progress.");
      return rows[0];
    },
    async adminAction(pin, action, durationSeconds) {
      if (!isConfigured) {
        const event = getDemoEvent();
        if (action === "reset") {
          setDemoPlayers([]);
          event.status = "joining";
          event.starts_at = null;
        } else if (action === "start") {
          event.status = "playing";
          event.starts_at = new Date().toISOString();
          event.duration_seconds = durationSeconds;
        } else {
          event.status = action === "open" ? "joining" : action;
        }
        localStorage.setItem("bingo-demo-event", JSON.stringify(event));
        return event;
      }
      const rows = await rpc("admin_bingo_action", {
        p_slug: config.EVENT_SLUG,
        p_pin: pin,
        p_action: action,
        p_duration_seconds: durationSeconds,
      });
      return rows?.[0] || null;
    },
  };
})();
