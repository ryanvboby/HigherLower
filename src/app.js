(function () {
  "use strict";

  const data = window.HIGHER_LOWER_DATA;
  const numberFormatter = new Intl.NumberFormat("en-GB");
  const bestKey = "higher-lower-health-best";
  const playerNameKey = "higher-lower-health-player";
  const leaderboardKey = "higher-lower-health-leaderboard";
  const maxLeaderboardEntries = 10;
  const revealDelayMs = 450;

  const elements = {
    score: document.querySelector("#score"),
    bestScore: document.querySelector("#best-score"),
    round: document.querySelector("#round"),
    sourceNote: document.querySelector("#source-note"),
    playerForm: document.querySelector("#player-form"),
    playerNameInput: document.querySelector("#player-name"),
    playerStatus: document.querySelector("#player-status"),
    startButton: document.querySelector("#start-button"),
    leftPanel: document.querySelector("#left-panel"),
    leftCode: document.querySelector("#left-code"),
    leftGroup: document.querySelector("#left-group"),
    leftName: document.querySelector("#left-name"),
    leftMetricLabel: document.querySelector("#left-metric-label"),
    leftValue: document.querySelector("#left-value"),
    rightPanel: document.querySelector("#right-panel"),
    rightCode: document.querySelector("#right-code"),
    rightGroup: document.querySelector("#right-group"),
    rightName: document.querySelector("#right-name"),
    rightMetricBox: document.querySelector("#right-metric-box"),
    rightMetricLabel: document.querySelector("#right-metric-label"),
    rightValue: document.querySelector("#right-value"),
    higherButton: document.querySelector("#higher-button"),
    lowerButton: document.querySelector("#lower-button"),
    inlineRestartButton: document.querySelector("#inline-restart-button"),
    resultPanel: document.querySelector("#result-panel"),
    resultEyebrow: document.querySelector("#result-eyebrow"),
    resultTitle: document.querySelector("#result-title"),
    resultCopy: document.querySelector("#result-copy"),
    restartButton: document.querySelector("#restart-button"),
    leaderboardList: document.querySelector("#leaderboard-list"),
    clearLeaderboardButton: document.querySelector("#clear-leaderboard-button")
  };

  const state = {
    items: [],
    left: null,
    right: null,
    playerName: loadPlayerName(),
    leaderboard: loadLeaderboard(),
    score: 0,
    round: 1,
    best: loadBestScore(),
    locked: false,
    gameOver: false,
    gameStarted: false,
    scoreRecorded: false,
    recentIds: []
  };

  init();

  function init() {
    if (!data || !Array.isArray(data.items) || data.items.length < 12) {
      renderFatalError();
      return;
    }

    state.items = data.items
      .filter((item) => Number.isFinite(item.value) && item.value > 0)
      .map((item, index) => ({ ...item, order: index }));

    if (state.items.length < 12) {
      renderFatalError();
      return;
    }

    bindEvents();
    renderLeaderboard();
    updateBest();
    updateSourceNote();
    renderWaitingState();
  }

  function bindEvents() {
    elements.playerForm.addEventListener("submit", handlePlayerSubmit);
    elements.higherButton.addEventListener("click", () => handleGuess("higher"));
    elements.lowerButton.addEventListener("click", () => handleGuess("lower"));
    elements.restartButton.addEventListener("click", startGame);
    elements.inlineRestartButton.addEventListener("click", startGame);
    elements.clearLeaderboardButton.addEventListener("click", clearLeaderboard);

    if (state.playerName) {
      elements.playerNameInput.value = state.playerName;
      elements.playerStatus.textContent = `Ready for ${state.playerName}.`;
    }

    document.addEventListener("keydown", (event) => {
      if (event.repeat) {
        return;
      }

      if (isTypingTarget(event.target)) {
        return;
      }

      const key = event.key.toLowerCase();

      if (key === "h") {
        handleGuess("higher");
      }

      if (key === "l") {
        handleGuess("lower");
      }

      if (event.key === "Enter" && state.gameOver) {
        startGame();
      }
    });
  }

  function handlePlayerSubmit(event) {
    event.preventDefault();
    const name = normalizePlayerName(elements.playerNameInput.value);

    if (!name) {
      promptForPlayerName();
      return;
    }

    state.playerName = name;
    elements.playerNameInput.value = name;
    savePlayerName(name);
    startGame();
  }

  function startGame() {
    const name = normalizePlayerName(state.playerName || elements.playerNameInput.value);

    if (!name) {
      promptForPlayerName();
      return;
    }

    state.playerName = name;
    savePlayerName(name);
    state.score = 0;
    state.round = 1;
    state.locked = false;
    state.gameOver = false;
    state.gameStarted = true;
    state.scoreRecorded = false;
    state.recentIds = [];
    state.left = pickAnyItem();
    rememberItem(state.left);
    state.right = pickNextItem(state.left);
    rememberItem(state.right);

    elements.resultPanel.hidden = true;
    clearPanelState();
    showGuessButtons();
    setButtonsDisabled(false);
    renderPlayerStatus();
    render();
  }

  function handleGuess(guess) {
    if (state.locked || state.gameOver || !state.left || !state.right) {
      return;
    }

    state.locked = true;
    setButtonsDisabled(true);
    revealRightValue();

    const isCorrect =
      guess === "higher"
        ? state.right.value > state.left.value
        : state.right.value < state.left.value;

    elements.rightPanel.classList.add(isCorrect ? "is-correct" : "is-wrong");

    if (isCorrect) {
      state.score += 1;
      state.round += 1;
      saveBestScore();
      updateScore();

      window.setTimeout(advanceRound, revealDelayMs);
      return;
    }

    state.gameOver = true;
    state.locked = false;
    recordScore();
    showRestartButton();
    showGameOver(guess);
  }

  function advanceRound() {
    const previousRight = state.right;
    const nextRight = pickNextItem(previousRight);

    if (!nextRight) {
      state.gameOver = true;
      state.locked = false;
      recordScore();
      showRestartButton();
      showNoMoreRounds();
      return;
    }

    state.left = previousRight;
    state.right = nextRight;
    rememberItem(state.right);
    state.locked = false;
    clearPanelState();
    setButtonsDisabled(false);
    render();
  }

  function render() {
    renderPanel("left", state.left, true);
    renderPanel("right", state.right, false);
    updateScore();
  }

  function renderPanel(side, item, showValue) {
    const prefix = side === "left" ? "left" : "right";
    elements[`${prefix}Code`].textContent = item.code || "Uncoded";
    elements[`${prefix}Group`].textContent = item.group || "Hospital episodes";
    elements[`${prefix}Name`].textContent = item.name;
    elements[`${prefix}MetricLabel`].textContent = data.metricLabel || "Total episodes";
    elements[`${prefix}Value`].textContent = showValue
      ? formatNumber(item.value)
      : "?";

    if (side === "right") {
      elements.rightMetricBox.classList.toggle("metric-box-hidden", !showValue);
    }
  }

  function revealRightValue() {
    elements.rightValue.textContent = formatNumber(state.right.value);
    elements.rightMetricBox.classList.remove("metric-box-hidden");
  }

  function showGameOver(guess) {
    const relation = state.right.value > state.left.value ? "higher" : "lower";
    const guessText = guess === "higher" ? "higher" : "lower";
    const answer = `${state.right.name} was ${relation} than ${state.left.name}.`;

    elements.resultEyebrow.textContent =
      guessText === relation ? "Result" : "Game over";
    elements.resultTitle.textContent = `${state.playerName}: ${state.score}`;
    elements.resultCopy.textContent = `${answer} ${formatNumber(state.right.value)} vs ${formatNumber(state.left.value)}.`;
    elements.resultPanel.hidden = false;
  }

  function pickAnyItem() {
    return state.items[randomInt(state.items.length)];
  }

  function pickNextItem(baseItem) {
    const baseLog = Math.log10(baseItem.value + 1);
    const recent = new Set(state.recentIds);
    const unusedItems = state.items.filter(
      (item) => item.id !== baseItem.id && item.value !== baseItem.value && !recent.has(item.id)
    );
    const pool = unusedItems.length > 8
      ? unusedItems
      : state.items.filter((item) => item.id !== baseItem.id && item.value !== baseItem.value);

    const maxLogDistance = state.score < 4 ? 1.45 : 0.9;
    const closeItems = pool.filter((item) => {
      const distance = Math.abs(Math.log10(item.value + 1) - baseLog);
      return distance >= 0.04 && distance <= maxLogDistance;
    });

    const candidates = closeItems.length > 12 ? closeItems : pool;
    if (candidates.length === 0) {
      return null;
    }

    return candidates[randomInt(candidates.length)];
  }

  function rememberItem(item) {
    if (!item) {
      return;
    }

    state.recentIds.push(item.id);

    if (state.recentIds.length > 80) {
      state.recentIds.shift();
    }
  }

  function updateScore() {
    elements.score.textContent = String(state.score);
    elements.round.textContent = String(state.round);
    updateBest();
  }

  function updateBest() {
    elements.bestScore.textContent = String(state.best);
  }

  function recordScore() {
    if (state.scoreRecorded || !state.playerName) {
      return;
    }

    state.scoreRecorded = true;
    state.leaderboard = [
      {
        name: state.playerName,
        score: state.score,
        round: state.round,
        date: new Date().toISOString()
      },
      ...state.leaderboard
    ]
      .sort((a, b) => b.score - a.score || new Date(b.date) - new Date(a.date))
      .slice(0, maxLeaderboardEntries);

    saveLeaderboard();
    renderLeaderboard();
  }

  function renderLeaderboard() {
    elements.leaderboardList.replaceChildren();

    if (state.leaderboard.length === 0) {
      const emptyItem = document.createElement("li");
      emptyItem.className = "leaderboard-empty";
      emptyItem.textContent = "No completed games yet.";
      elements.leaderboardList.append(emptyItem);
      return;
    }

    state.leaderboard.forEach((entry, index) => {
      const item = document.createElement("li");
      const rank = document.createElement("span");
      const name = document.createElement("strong");
      const score = document.createElement("span");
      const meta = document.createElement("small");

      rank.className = "leaderboard-rank";
      name.className = "leaderboard-name";
      score.className = "leaderboard-score";
      meta.className = "leaderboard-meta";

      rank.textContent = `#${index + 1}`;
      name.textContent = entry.name;
      score.textContent = String(entry.score);
      meta.textContent = `Round ${entry.round || entry.score + 1}`;

      item.append(rank, name, score, meta);
      elements.leaderboardList.append(item);
    });
  }

  function clearLeaderboard() {
    state.leaderboard = [];
    saveLeaderboard();
    renderLeaderboard();
  }

  function saveBestScore() {
    if (state.score <= state.best) {
      return;
    }

    state.best = state.score;
    try {
      window.localStorage.setItem(bestKey, String(state.best));
    } catch {
      return;
    }
  }

  function loadBestScore() {
    try {
      const stored = Number(window.localStorage.getItem(bestKey));
      return Number.isFinite(stored) && stored > 0 ? stored : 0;
    } catch {
      return 0;
    }
  }

  function savePlayerName(name) {
    try {
      window.localStorage.setItem(playerNameKey, name);
    } catch {
      return;
    }
  }

  function loadPlayerName() {
    try {
      return normalizePlayerName(window.localStorage.getItem(playerNameKey));
    } catch {
      return "";
    }
  }

  function saveLeaderboard() {
    try {
      window.localStorage.setItem(leaderboardKey, JSON.stringify(state.leaderboard));
    } catch {
      return;
    }
  }

  function loadLeaderboard() {
    try {
      const stored = JSON.parse(window.localStorage.getItem(leaderboardKey) || "[]");

      if (!Array.isArray(stored)) {
        return [];
      }

      return stored
        .map((entry) => ({
          name: normalizePlayerName(entry.name) || "Player",
          score: Math.max(0, Number.parseInt(entry.score, 10) || 0),
          round: Math.max(1, Number.parseInt(entry.round, 10) || 1),
          date: typeof entry.date === "string" ? entry.date : new Date(0).toISOString()
        }))
        .sort((a, b) => b.score - a.score || new Date(b.date) - new Date(a.date))
        .slice(0, maxLeaderboardEntries);
    } catch {
      return [];
    }
  }

  function updateSourceNote() {
    const years = data.yearRange || "1998-2025";
    const metric = data.metricLabel || "finished consultant episodes";
    elements.sourceNote.textContent = `Metric: ${metric}, ${years}. ${state.items.length} game entries.`;
  }

  function setButtonsDisabled(disabled) {
    elements.higherButton.disabled = disabled;
    elements.lowerButton.disabled = disabled;
  }

  function showGuessButtons() {
    elements.higherButton.hidden = false;
    elements.lowerButton.hidden = false;
    elements.inlineRestartButton.hidden = true;
  }

  function showRestartButton() {
    elements.higherButton.hidden = true;
    elements.lowerButton.hidden = true;
    elements.inlineRestartButton.hidden = false;
  }

  function clearPanelState() {
    elements.rightPanel.classList.remove("is-correct", "is-wrong");
    elements.rightMetricBox.classList.add("metric-box-hidden");
  }

  function renderFatalError() {
    setButtonsDisabled(true);
    elements.leftName.textContent = "Game data is missing";
    elements.rightName.textContent = "Run npm run build:data";
    elements.resultEyebrow.textContent = "Setup";
    elements.resultTitle.textContent = "No playable dataset found";
    elements.resultCopy.textContent =
      "Generate data/game-data.js from the aggregate JSON before opening the game.";
    elements.resultPanel.hidden = false;
  }

  function showNoMoreRounds() {
    elements.resultEyebrow.textContent = "Complete";
    elements.resultTitle.textContent = `${state.playerName}: ${state.score}`;
    elements.resultCopy.textContent =
      "There are no more comparable entries available in this run.";
    elements.resultPanel.hidden = false;
  }

  function renderWaitingState() {
    state.gameStarted = false;
    elements.leftCode.textContent = "HL";
    elements.leftGroup.textContent = "Classic mode";
    elements.leftName.textContent = "Enter your name";
    elements.leftMetricLabel.textContent = data.metricLabel || "Total episodes";
    elements.leftValue.textContent = "--";
    elements.rightCode.textContent = "--";
    elements.rightGroup.textContent = "Leaderboard enabled";
    elements.rightName.textContent = "Start a new run";
    elements.rightMetricLabel.textContent = data.metricLabel || "Total episodes";
    elements.rightValue.textContent = "?";
    elements.resultPanel.hidden = true;
    clearPanelState();
    showGuessButtons();
    setButtonsDisabled(true);
    updateScore();

    if (!state.playerName) {
      elements.playerNameInput.focus();
    }
  }

  function renderPlayerStatus() {
    elements.startButton.textContent = "Restart game";
    elements.playerStatus.textContent = `Playing as ${state.playerName}.`;
  }

  function promptForPlayerName() {
    elements.playerStatus.textContent = "Please enter a name before playing.";
    elements.playerNameInput.focus();
  }

  function normalizePlayerName(value) {
    return String(value || "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 24);
  }

  function isTypingTarget(target) {
    const tagName = target && target.tagName;
    return tagName === "INPUT" || tagName === "TEXTAREA" || tagName === "SELECT";
  }

  function formatNumber(value) {
    return numberFormatter.format(Math.round(value));
  }

  function randomInt(max) {
    return Math.floor(Math.random() * max);
  }
})();
