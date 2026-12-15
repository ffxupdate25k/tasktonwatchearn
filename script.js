const tg = window.Telegram.WebApp;
tg.ready();
tg.expand();

const user = tg.initDataUnsafe && tg.initDataUnsafe.user ? tg.initDataUnsafe.user : {};
const WEBHOOK = new URLSearchParams(location.search).get("webhook") || "";

const TOTAL = 4;
const TOTAL_REWARD = 0.0028;
let current = 1;
let completed = 0;
let isWatching = false;

const btn = document.getElementById("watchBtn");
const title = document.getElementById("title");
const statusText = document.getElementById("statusText");
const counter = document.getElementById("counter");
const progress = document.getElementById("progress");
const steps = Array.from(document.querySelectorAll(".step"));

function updateUI() {
  counter.textContent = `${completed}/${TOTAL}`;
  progress.style.width = `${(completed / TOTAL) * 100}%`;
  title.textContent = completed === TOTAL ? "All ads completed" : `Ad ${current} is ready`;
  statusText.textContent = completed === TOTAL ? "Your reward has been verified" : "Tap below to start watching";
  btn.querySelector("span:nth-child(2)").textContent = `Watch Ad ${current} of ${TOTAL}`;
  steps.forEach((step, index) => {
    step.classList.toggle("active", index < completed);
    step.classList.toggle("current", index === completed);
  });
}

async function sendRewardWebhook() {
  if (!WEBHOOK) return;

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
    throw new Error("Reward verification could not be confirmed.");
  }
}

updateUI();

btn.addEventListener("click", async () => {
  if (isWatching || completed >= TOTAL) return;

  isWatching = true;
  btn.disabled = true;
  title.textContent = "Opening rewarded ad...";
  statusText.textContent = "Please keep this page open";

  try {
    if (typeof window.show_12477889 !== "function") {
      throw new Error("Ad service is temporarily unavailable.");
    }

    await window.show_12477889();

    completed += 1;
    current = Math.min(completed + 1, TOTAL);
    updateUI();

    if (completed < TOTAL) {
      isWatching = false;
      btn.disabled = false;
      if (tg.HapticFeedback) tg.HapticFeedback.impactOccurred("light");
      return;
    }

    await sendRewardWebhook();

    document.getElementById("taskCard").style.display = "none";
    document.getElementById("successCard").style.display = "block";

    if (tg.HapticFeedback) tg.HapticFeedback.notificationOccurred("success");
    setTimeout(() => tg.close(), 1800);
  } catch (error) {
    // If webhook delivery fails, keep the completed ad count and allow a safe retry.
    isWatching = false;
    btn.disabled = false;
    title.textContent = completed >= TOTAL ? "Ads completed — verification pending" : `Ad ${current} not completed`;
    statusText.textContent = error && error.message ? error.message : "Please try again.";
    if (completed >= TOTAL) {
      btn.querySelector("span:nth-child(2)").textContent = "Retry reward verification";
      btn.onclick = async (event) => {
        event.preventDefault();
        if (isWatching) return;
        isWatching = true;
        btn.disabled = true;
        try {
          await sendRewardWebhook();
          document.getElementById("taskCard").style.display = "none";
          document.getElementById("successCard").style.display = "block";
          if (tg.HapticFeedback) tg.HapticFeedback.notificationOccurred("success");
          setTimeout(() => tg.close(), 1800);
        } catch (retryError) {
          isWatching = false;
          btn.disabled = false;
          statusText.textContent = "Verification failed. Tap to retry.";
        }
      };
    }
  }
});
