(function () {
  const config = window.BINGO_CONFIG;
  const api = window.bingoApi;
  const storageKey = `bingo-session:${config.EVENT_SLUG}`;
  let session = JSON.parse(localStorage.getItem(storageKey) || "null");
  let event = null;
  let selectedIndex = null;
  let celebrated = Boolean(session?.is_bingo);

  const joinView = document.getElementById("join-view");
  const gameView = document.getElementById("game-view");
  const joinForm = document.getElementById("join-form");
  const joinError = document.getElementById("join-error");
  const grid = document.getElementById("bingo-grid");
  const entryModal = document.getElementById("entry-modal");
  const rulesModal = document.getElementById("rules-modal");
  const entryForm = document.getElementById("entry-form");
  const entryError = document.getElementById("entry-error");
  const matchName = document.getElementById("match-name");
  const clearSquare = document.getElementById("clear-square");
  const celebration = document.getElementById("bingo-celebration");

  const categoryLabels = {
    career: "Career & growth",
    collaboration: "Strengths & collaboration",
    fun: "Fun fact",
    observable: "Quick match",
    leader: "Golden connection",
  };

  function persist() {
    localStorage.setItem(storageKey, JSON.stringify(session));
  }

  function showGame() {
    joinView.classList.add("hidden");
    gameView.classList.remove("hidden");
    document.getElementById("player-name").textContent = session.display_name;
    if (!api.isConfigured) document.getElementById("mode-banner").classList.remove("hidden");
    renderCard();
    showEventState();
  }

  function showEventState() {
    const message = document.getElementById("event-message");
    if (!event || event.status === "playing") {
      message.classList.add("hidden");
      return;
    }
    const copy = {
      joining: "You’re in! Start when the facilitator gives the signal.",
      paused: "The game is briefly paused.",
      finished: "Time is up — thank you for making new connections!",
    };
    message.textContent = copy[event.status] || "";
    message.classList.toggle("hidden", !message.textContent);
  }

  function renderCard() {
    grid.innerHTML = "";
    session.card.forEach((prompt, index) => {
      const completedName = session.completed?.[index];
      const button = document.createElement("button");
      button.type = "button";
      button.className = `bingo-square category-${prompt.category}${completedName ? " completed" : ""}`;
      button.innerHTML = `
        <span class="square-check">${completedName ? "✓" : index + 1}</span>
        <span class="square-text">${escapeHtml(prompt.text)}</span>
        ${completedName ? `<span class="matched-name">${escapeHtml(completedName)}</span>` : ""}
      `;
      button.addEventListener("click", () => openEntry(index));
      grid.appendChild(button);
    });
    document.getElementById("completed-count").textContent = Object.keys(session.completed || {}).length;
  }

  function escapeHtml(value) {
    const element = document.createElement("span");
    element.textContent = value;
    return element.innerHTML;
  }

  function openEntry(index) {
    selectedIndex = index;
    const prompt = session.card[index];
    document.getElementById("modal-category").textContent = categoryLabels[prompt.category];
    document.getElementById("modal-category").className = `category-chip category-${prompt.category}`;
    document.getElementById("modal-statement").textContent = prompt.text;
    document.getElementById("square-index").value = index;
    matchName.value = session.completed?.[index] || "";
    entryError.textContent = "";
    clearSquare.classList.toggle("hidden", !session.completed?.[index]);
    entryModal.classList.remove("hidden");
    setTimeout(() => matchName.focus(), 100);
  }

  function closeEntry() {
    entryModal.classList.add("hidden");
    selectedIndex = null;
  }

  async function saveCompleted(completed) {
    const submitButton = entryForm.querySelector('button[type="submit"]');
    submitButton.disabled = true;
    try {
      const result = await api.saveProgress(session.player_id, session.player_token, completed);
      session.completed = completed;
      session.is_bingo = result.is_bingo;
      persist();
      renderCard();
      closeEntry();
      if (session.is_bingo && !celebrated) {
        celebrated = true;
        celebration.classList.remove("hidden");
      }
    } catch (error) {
      entryError.textContent = error.message;
    } finally {
      submitButton.disabled = false;
    }
  }

  joinForm.addEventListener("submit", async (eventObject) => {
    eventObject.preventDefault();
    joinError.textContent = "";
    const displayName = document.getElementById("display-name").value.trim();
    if (displayName.length < 2) {
      joinError.textContent = "Please enter at least two characters.";
      return;
    }
    const button = joinForm.querySelector("button");
    button.disabled = true;
    try {
      const card = window.createBingoCard();
      const joined = await api.join(displayName, card);
      session = {
        player_id: joined.player_id,
        player_token: joined.player_token,
        display_name: displayName,
        card,
        completed: {},
        is_bingo: false,
      };
      persist();
      showGame();
      rulesModal.classList.remove("hidden");
    } catch (error) {
      joinError.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });

  entryForm.addEventListener("submit", async (eventObject) => {
    eventObject.preventDefault();
    const name = matchName.value.trim();
    if (name.length < 2) {
      entryError.textContent = "Please enter at least two characters.";
      return;
    }
    const completed = { ...(session.completed || {}) };
    const duplicateCount = Object.entries(completed).filter(
      ([index, existingName]) => Number(index) !== selectedIndex && existingName.toLowerCase() === name.toLowerCase(),
    ).length;
    if (duplicateCount >= 2) {
      entryError.textContent = "The same person can appear no more than twice.";
      return;
    }
    completed[selectedIndex] = name;
    await saveCompleted(completed);
  });

  clearSquare.addEventListener("click", async () => {
    const completed = { ...(session.completed || {}) };
    delete completed[selectedIndex];
    await saveCompleted(completed);
  });

  document.querySelectorAll("[data-close-modal]").forEach((element) => element.addEventListener("click", closeEntry));
  document.getElementById("rules-button").addEventListener("click", () => rulesModal.classList.remove("hidden"));
  document.querySelectorAll("[data-close-rules]").forEach((element) =>
    element.addEventListener("click", () => rulesModal.classList.add("hidden")),
  );
  document.getElementById("continue-button").addEventListener("click", () => celebration.classList.add("hidden"));

  api.getEvent()
    .then((eventData) => {
      event = eventData;
      showEventState();
    })
    .catch((error) => {
      joinError.textContent = error.message;
    });

  if (session?.player_id && session?.card?.length === 9) showGame();
})();
