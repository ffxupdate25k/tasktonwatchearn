const tg = window.Telegram.WebApp;
tg.ready();
tg.expand();

const user = tg.initDataUnsafe && tg.initDataUnsafe.user ? tg.initDataUnsafe.user : {};
const WEBHOOK = new URLSearchParams(location.search).get("webhook") || "";

const TOTAL = 4;
const TOTAL_REWARD = 0.0028;
const MIN_AD_SECONDS = 5;

let completed = 0;
let isWatching = false;
let webhookSent = false;

const btn = document.getElementById("watchBtn");
const title = document.getElementById("title");
const statusText = document.getElementById("statusText");
const counter = document.getElementById("counter");
const progress = document.getElementById("progress");
const steps = Array.from(document.querySelectorAll(".step"));

function updateUI() {
  const nextAd = Math.min(completed + 1, TOTAL);
  counter.textContent = `${completed}/${TOTAL}`;
  progress.style.width = `${(completed / TOTAL) * 100}%`;
  title.textContent = completed === TOTAL ? "All ads completed" : `Ad ${nextAd} is ready`;
  statusText.textContent = completed === TOTAL
    ? "Your reward has been submitted"
    : "Tap below to start watching";
  btn.querySelector("span:nth-child(2)").textContent =
    completed === TOTAL ? "Reward submitted" : `Watch Ad ${nextAd} of ${TOTAL}`;

  steps.forEach((step, index) => {
    step.classList.toggle("active", index < completed);
    step.classList.toggle("current", index === completed);
  });
}

function startCountdown(startedAt) {
  return new Promise((resolve) => {
    let remaining = MIN_AD_SECONDS;

    const render = () => {
      const elapsed = (Date.now() - startedAt) / 1000;
      remaining = Math.max(0, Math.ceil(MIN_AD_SECONDS - elapsed));
      statusText.textContent = remaining > 0
        ? `Keep the ad open • ${remaining}s remaining`
        : "5 seconds completed • Finish closing the ad";
      if (remaining <= 0) {
        clearInterval(timer);
        resolve();
      }
    };

    render();
    const timer = setInterval(render, 200);
  });
}

async function sendRewardWebhook() {
  if (webhookSent) return;
  if (!WEBHOOK) {
    throw new Error("Webhook URL is missing. Please contact support.");
  }

  const response = await fetch(WEBHOOK, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      user_id: user.id || null,
      status: "success",
      ads_completed: TOTAL,
      reward: TOTAL_REWARD
    })
  });

  if (!response.ok) {
    throw new Error("Webhook delivery failed. Tap retry to submit again.");
  }

  webhookSent = true;
}

function showSuccess() {
  document.getElementById("taskCard").style.display = "none";
  document.getElementById("successCard").style.display = "block";
  if (tg.HapticFeedback) tg.HapticFeedback.notificationOccurred("success");
}

updateUI();

btn.addEventListener("click", async () => {
  if (isWatching || completed >= TOTAL || webhookSent) return;

  isWatching = true;
  btn.disabled = true;

  const adNumber = completed + 1;
  const startedAt = Date.now();

  title.textContent = `Ad ${adNumber} is opening`;
  statusText.textContent = `Keep the ad open • ${MIN_AD_SECONDS}s remaining`;

  try {
    if (typeof window.show_12477889 !== "function") {
      throw new Error("Ad service is temporarily unavailable.");
    }

    // The timer runs while the rewarded-ad promise is active.
    const adPromise = Promise.resolve().then(() => window.show_12477889());
    const countdownPromise = startCountdown(startedAt);

    const adResult = await adPromise;
    const elapsedSeconds = (Date.now() - startedAt) / 1000;

    // Closing/cancelling before the required time never advances progress.
    if (elapsedSeconds < MIN_AD_SECONDS) {
      throw new Error("Ad closed too early. Keep it open for the full 5 seconds and try again.");
    }

    await countdownPromise;

    completed += 1;
    updateUI();

    if (tg.HapticFeedback) tg.HapticFeedback.impactOccurred("light");

    if (completed < TOTAL) {
      isWatching = false;
      btn.disabled = false;
      return;
    }

    // Submit as soon as the fourth valid ad is completed.
    title.textContent = "Submitting your reward...";
    statusText.textContent = "Sending reward confirmation now";
    btn.querySelector("span:nth-child(2)").textContent = "Submitting reward...";

    await sendRewardWebhook();
    showSuccess();
  } catch (error) {
    isWatching = false;
    btn.disabled = false;

    if (completed >= TOTAL && !webhookSent) {
      title.textContent = "Reward submission pending";
      statusText.textContent = error && error.message
        ? error.message
        : "Webhook failed. Tap below to retry.";
      btn.querySelector("span:nth-child(2)").textContent = "Retry webhook";
      btn.onclick = async (event) => {
        event.preventDefault();
        if (isWatching || webhookSent) return;
        isWatching = true;
        btn.disabled = true;
        try {
          await sendRewardWebhook();
          showSuccess();
        } catch (retryError) {
          isWatching = false;
          btn.disabled = false;
          statusText.textContent = retryError && retryError.message
            ? retryError.message
            : "Webhook failed. Tap to retry.";
        }
      };
      return;
    }

    title.textContent = `Ad ${completed + 1} not completed`;
    statusText.textContent = error && error.message
      ? error.message
      : "The ad was not completed. Please try again.";
    btn.querySelector("span:nth-child(2)").textContent = `Retry Ad ${completed + 1} of ${TOTAL}`;
  }
});
