const DEFAULT_CONFIG = {
  maxBid: 1000,
  minDelay: 800,
  maxDelay: 1800,
  botStatus: "Parado",
  bidCount: 0,
  alertReason: ""
};

const maxBidInput = document.getElementById("maxBid");
const minDelayInput = document.getElementById("minDelay");
const maxDelayInput = document.getElementById("maxDelay");
const toggleBtn = document.getElementById("toggleBtn");
const resetCountBtn = document.getElementById("resetCountBtn");
const statusBadge = document.getElementById("statusBadge");
const statusText = document.getElementById("statusText");
const bidCountEl = document.getElementById("bidCount");
const alertBox = document.getElementById("alertBox");
const alertMessage = document.getElementById("alertMessage");
const saveIndicator = document.getElementById("saveIndicator");

let currentStatus = "Parado";
let saveTimeout = null;

function renderStatus(status, alertReason = "") {
  currentStatus = status;
  statusText.textContent = status;
  statusBadge.textContent = status;
  statusBadge.className = "badge";

  if (status === "Rodando") {
    statusBadge.classList.add("badge-running");
    toggleBtn.textContent = "Parar Auto Bidder";
    toggleBtn.className = "btn btn-stop";
    alertBox.classList.add("hidden");
  } else if (status === "Pausado por Alerta") {
    statusBadge.classList.add("badge-paused");
    toggleBtn.textContent = "Retomar Auto Bidder";
    toggleBtn.className = "btn btn-start";
    alertBox.classList.remove("hidden");
    alertMessage.textContent =
      alertReason || "Modal de erro, limite ou Captcha detectado. Verifique o Web App.";
  } else {
    statusBadge.classList.add("badge-stopped");
    toggleBtn.textContent = "Iniciar Auto Bidder";
    toggleBtn.className = "btn btn-start";
    if (alertReason) {
      alertBox.classList.remove("hidden");
      alertMessage.textContent = alertReason;
    } else {
      alertBox.classList.add("hidden");
    }
  }
}

function showSaveFeedback() {
  saveIndicator.textContent = "Salvando...";
  clearTimeout(saveTimeout);
  saveTimeout = setTimeout(() => {
    saveIndicator.textContent = "Configurações salvas";
  }, 500);
}

function getValidatedConfig() {
  const maxBid = Math.max(150, parseInt(maxBidInput.value, 10) || DEFAULT_CONFIG.maxBid);
  const minDelay = Math.max(200, parseInt(minDelayInput.value, 10) || DEFAULT_CONFIG.minDelay);
  const rawMaxDelay = Math.max(200, parseInt(maxDelayInput.value, 10) || DEFAULT_CONFIG.maxDelay);
  const maxDelay = Math.max(minDelay, rawMaxDelay);

  return { maxBid, minDelay, maxDelay };
}

async function saveConfig() {
  const config = getValidatedConfig();
  await chrome.storage.local.set(config);
  showSaveFeedback();
  return config;
}

async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function sendMessageToActiveTab(payload) {
  const tab = await getActiveTab();
  if (!tab || !tab.id) {
    throw new Error("Nenhuma aba ativa encontrada.");
  }

  try {
    return await chrome.tabs.sendMessage(tab.id, payload);
  } catch (err) {
    throw new Error(
      "Abra o Web App do EA FC 27 (ea.com/.../ultimate-team/web-app) para controlar o bot."
    );
  }
}

async function initPopup() {
  const data = await chrome.storage.local.get(DEFAULT_CONFIG);

  maxBidInput.value = data.maxBid;
  minDelayInput.value = data.minDelay;
  maxDelayInput.value = data.maxDelay;
  bidCountEl.textContent = data.bidCount;
  renderStatus(data.botStatus, data.alertReason);

  // Tenta sincronizar estado ao vivo com o content script na aba ativa
  try {
    const response = await sendMessageToActiveTab({ type: "GET_STATUS" });
    if (response && response.status) {
      bidCountEl.textContent = response.bidCount ?? data.bidCount;
      renderStatus(response.status, response.alertReason || "");
    }
  } catch {
    // Usuário pode estar em outra aba apenas ajustando configurações
  }
}

[maxBidInput, minDelayInput, maxDelayInput].forEach((input) => {
  input.addEventListener("input", () => {
    saveConfig();
  });
});

toggleBtn.addEventListener("click", async () => {
  const config = await saveConfig();

  if (currentStatus === "Rodando") {
    try {
      await sendMessageToActiveTab({ type: "STOP" });
      renderStatus("Parado", "");
    } catch (err) {
      await chrome.storage.local.set({ botStatus: "Parado", alertReason: "" });
      renderStatus("Parado", err.message);
    }
    return;
  }

  try {
    await sendMessageToActiveTab({
      type: "START",
      config
    });
    renderStatus("Rodando", "");
  } catch (err) {
    renderStatus("Parado", err.message);
  }
});

resetCountBtn.addEventListener("click", async () => {
  await chrome.storage.local.set({ bidCount: 0 });
  bidCountEl.textContent = "0";
  try {
    await sendMessageToActiveTab({ type: "RESET_COUNT" });
  } catch {
    // Ignora se não estiver na aba do Web App
  }
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== "local") return;

  if (changes.bidCount) {
    bidCountEl.textContent = changes.bidCount.newValue ?? 0;
  }
  if (changes.botStatus || changes.alertReason) {
    chrome.storage.local.get(["botStatus", "alertReason"], (res) => {
      renderStatus(res.botStatus || "Parado", res.alertReason || "");
    });
  }
});

document.addEventListener("DOMContentLoaded", initPopup);
