/**
 * FC 27 Auto Bidder - Content Script
 *
 * Centralize todas as classes e seletores CSS do Web App no objeto SELECTORS abaixo.
 * Caso a EA atualize o layout, basta ajustar este objeto.
 */
const SELECTORS = {
  // Lista e itens de cartas no mercado de transferências
  cardListContainer: ".paginated-item-list ul, .SearchResults .itemList",
  cardItem: ".listFUTItem",

  // Estados da carta (maior lance já é seu, superado, expirado)
  highestBidIndicator: ".highest-bid, .won, .has-highest-bid",
  expiredIndicator: ".expired",

  // Painel de detalhes da carta selecionada
  bidInput: ".DetailPanel input.ut-number-input-control, .bidOptions input.numericInput",
  bidButton: ".DetailPanel button.bidButton, .bidOptions button.btn-standard.call-to-action",

  // Paginação
  nextPageButton: ".pagingContainer button.next, .pagination .next",

  // Modais de erro, limite de requisições (rate limit) e Captcha
  errorModal: ".ut-dialog-view, .view-modal-container .ea-dialog-view, .ui-dialog-error",
  captchaModal:
    ".ut-captcha-view, [class*='captcha'], iframe[src*='captcha'], iframe[src*='arkose'], iframe[src*='funcaptcha']",
  modalTextContainer: ".ea-dialog-view .ut-dialog-body, .view-modal-container"
};

const ALERT_KEYWORDS = [
  "captcha",
  "too many",
  "limit",
  "temporarily",
  "erro",
  "error",
  "verificação",
  "verification",
  "blocked",
  "unable to",
  "expired"
];

let isRunning = false;
let stopRequested = false;
let currentStatus = "Parado";
let alertReason = "";
let bidCount = 0;
let currentConfig = {
  maxBid: 1000,
  minDelay: 800,
  maxDelay: 1800
};

/**
 * Dispara eventos reais de mouse (mousedown, mouseup, click) para compatibilidade
 * com o framework de UI do Web App da EA.
 */
function dispatchRealClick(element) {
  if (!element) return false;

  const eventOptions = {
    bubbles: true,
    cancelable: true,
    view: window
  };

  element.dispatchEvent(new MouseEvent("mousedown", eventOptions));
  element.dispatchEvent(new MouseEvent("mouseup", eventOptions));
  element.dispatchEvent(new MouseEvent("click", eventOptions));
  return true;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getRandomDelay(minMs, maxMs) {
  const min = Math.max(200, Number(minMs) || 800);
  const max = Math.max(min, Number(maxMs) || 1800);
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function parseNumericValue(raw) {
  if (!raw) return 0;
  const digits = String(raw).replace(/[^\d]/g, "");
  return digits ? parseInt(digits, 10) : 0;
}

function isElementVisible(el) {
  if (!el) return false;
  const style = window.getComputedStyle(el);
  return style.display !== "none" && style.visibility !== "hidden" && el.offsetParent !== null;
}

async function syncStateToStorage() {
  try {
    await chrome.storage.local.set({
      botStatus: currentStatus,
      bidCount,
      alertReason
    });
  } catch (err) {
    console.warn("[FC27 Auto Bidder] Falha ao salvar estado:", err);
  }
}

/**
 * Verifica se há algum modal de erro, rate-limit ou Captcha visível na tela.
 */
function detectBlockingAlert() {
  const captchaEl = document.querySelector(SELECTORS.captchaModal);
  if (captchaEl && isElementVisible(captchaEl)) {
    return "Captcha detectado! Resolva manualmente antes de continuar.";
  }

  const errorModal = document.querySelector(SELECTORS.errorModal);
  if (errorModal && isElementVisible(errorModal)) {
    const textContent = (
      errorModal.innerText ||
      document.querySelector(SELECTORS.modalTextContainer)?.innerText ||
      ""
    )
      .trim()
      .toLowerCase();

    const matched = ALERT_KEYWORDS.some((kw) => textContent.includes(kw));
    if (matched || textContent.length > 0) {
      return "Modal de alerta/erro ou limite de requisições detectado.";
    }
  }

  return null;
}

async function pauseByAlert(reason) {
  if (currentStatus === "Pausado por Alerta") return;
  isRunning = false;
  stopRequested = true;
  currentStatus = "Pausado por Alerta";
  alertReason = reason;
  console.warn("[FC27 Auto Bidder] Pausado por Alerta:", reason);
  await syncStateToStorage();
}

/**
 * MutationObserver contínuo para pausar imediatamente quando surgir
 * qualquer modal de erro, limite ou Captcha.
 */
const alertObserver = new MutationObserver(() => {
  if (!isRunning) return;
  const reason = detectBlockingAlert();
  if (reason) {
    pauseByAlert(reason);
  }
});

function startAlertObserver() {
  if (!document.body) return;
  alertObserver.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["class", "style"]
  });
}

function hasHighestBid(cardElement) {
  if (!cardElement) return false;
  if (cardElement.matches(SELECTORS.highestBidIndicator)) return true;
  return Boolean(cardElement.querySelector(SELECTORS.highestBidIndicator));
}

function isCardExpired(cardElement) {
  if (!cardElement) return false;
  if (cardElement.matches(SELECTORS.expiredIndicator)) return true;
  return Boolean(cardElement.querySelector(SELECTORS.expiredIndicator));
}

function isButtonDisabled(button) {
  if (!button) return true;
  return (
    button.disabled ||
    button.classList.contains("disabled") ||
    button.getAttribute("aria-disabled") === "true"
  );
}

/**
 * Loop principal de Mass Bidding.
 */
async function runBiddingLoop() {
  isRunning = true;
  stopRequested = false;
  currentStatus = "Rodando";
  alertReason = "";
  await syncStateToStorage();

  while (isRunning && !stopRequested) {
    const blockingReason = detectBlockingAlert();
    if (blockingReason) {
      await pauseByAlert(blockingReason);
      break;
    }

    const cards = Array.from(document.querySelectorAll(SELECTORS.cardItem));

    if (cards.length === 0) {
      console.info("[FC27 Auto Bidder] Nenhuma carta visível encontrada.");
      await sleep(getRandomDelay(currentConfig.minDelay, currentConfig.maxDelay));
      if (stopRequested) break;
      continue;
    }

    for (const card of cards) {
      if (!isRunning || stopRequested) break;

      const alert = detectBlockingAlert();
      if (alert) {
        await pauseByAlert(alert);
        break;
      }

      if (hasHighestBid(card) || isCardExpired(card)) {
        continue;
      }

      // Seleciona a carta para carregar os detalhes e o input de lance
      dispatchRealClick(card);
      await sleep(getRandomDelay(350, 650));

      if (!isRunning || stopRequested) break;

      const postSelectAlert = detectBlockingAlert();
      if (postSelectAlert) {
        await pauseByAlert(postSelectAlert);
        break;
      }

      // Verifica novamente após selecionar se a carta já tem o maior lance
      if (hasHighestBid(card)) {
        continue;
      }

      const bidInput = document.querySelector(SELECTORS.bidInput);
      const bidButton = document.querySelector(SELECTORS.bidButton);

      if (!bidInput || !bidButton || isButtonDisabled(bidButton)) {
        continue;
      }

      // Lê o valor atual do input de lance antes de confirmar
      const currentBidValue = parseNumericValue(bidInput.value);
      if (currentBidValue <= 0 || currentBidValue > currentConfig.maxBid) {
        console.debug(
          `[FC27 Auto Bidder] Lance ignorado: valor (${currentBidValue}) acima do máximo (${currentConfig.maxBid}).`
        );
        continue;
      }

      // Confirma o lance
      dispatchRealClick(bidButton);
      bidCount += 1;
      await syncStateToStorage();

      const actionDelay = getRandomDelay(currentConfig.minDelay, currentConfig.maxDelay);
      await sleep(actionDelay);
    }

    if (!isRunning || stopRequested) break;

    // Avança para a próxima página ao final da lista
    const nextBtn = document.querySelector(SELECTORS.nextPageButton);
    if (nextBtn && isElementVisible(nextBtn) && !isButtonDisabled(nextBtn)) {
      dispatchRealClick(nextBtn);
      await sleep(getRandomDelay(currentConfig.minDelay + 400, currentConfig.maxDelay + 700));
    } else {
      // Sem próxima página disponível: encerra o ciclo com segurança
      console.info("[FC27 Auto Bidder] Fim das páginas disponíveis. Parando.");
      stopRequested = true;
      isRunning = false;
      currentStatus = "Parado";
      await syncStateToStorage();
      break;
    }
  }

  if (currentStatus === "Rodando") {
    isRunning = false;
    currentStatus = "Parado";
    await syncStateToStorage();
  }
}

function stopBiddingLoop() {
  stopRequested = true;
  isRunning = false;
  if (currentStatus !== "Pausado por Alerta") {
    currentStatus = "Parado";
  }
  syncStateToStorage();
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || !message.type) return;

  if (message.type === "START") {
    if (message.config) {
      currentConfig = {
        maxBid: Number(message.config.maxBid) || 1000,
        minDelay: Number(message.config.minDelay) || 800,
        maxDelay: Number(message.config.maxDelay) || 1800
      };
    }

    const immediateAlert = detectBlockingAlert();
    if (immediateAlert) {
      pauseByAlert(immediateAlert);
      sendResponse({ status: currentStatus, bidCount, alertReason });
      return true;
    }

    if (!isRunning) {
      runBiddingLoop();
    }
    sendResponse({ status: "Rodando", bidCount, alertReason: "" });
    return true;
  }

  if (message.type === "STOP") {
    alertReason = "";
    currentStatus = "Parado";
    stopBiddingLoop();
    sendResponse({ status: "Parado", bidCount, alertReason: "" });
    return true;
  }

  if (message.type === "RESET_COUNT") {
    bidCount = 0;
    syncStateToStorage();
    sendResponse({ status: currentStatus, bidCount });
    return true;
  }

  if (message.type === "GET_STATUS") {
    sendResponse({
      status: currentStatus,
      bidCount,
      alertReason
    });
    return true;
  }
});

// Inicializa estado salvo e ativa o observer de alertas
chrome.storage.local.get(
  { maxBid: 1000, minDelay: 800, maxDelay: 1800, bidCount: 0 },
  (stored) => {
    currentConfig = {
      maxBid: Number(stored.maxBid) || 1000,
      minDelay: Number(stored.minDelay) || 800,
      maxDelay: Number(stored.maxDelay) || 1800
    };
    bidCount = Number(stored.bidCount) || 0;
    chrome.storage.local.set({ botStatus: "Parado", alertReason: "" });
  }
);

startAlertObserver();
