// ==========================================
// PWA & Service Worker Registration & Handling
// ==========================================
let deferredPrompt = null;

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("/sw.js")
      .then((reg) => {
        console.log("⚡ Neon PWA Service Worker Registered:", reg.scope);
      })
      .catch((err) => {
        console.warn("PWA Service Worker Registration Failed:", err);
      });
  });
}

// Offline Connection Monitoring
window.addEventListener("offline", () => {
  showOfflineBanner(true);
});

window.addEventListener("online", () => {
  showOfflineBanner(false);
});

function showOfflineBanner(show) {
  let banner = document.getElementById("offlineBanner");
  if (show) {
    if (!banner) {
      banner = document.createElement("div");
      banner.id = "offlineBanner";
      banner.className = "offline-banner";
      banner.innerHTML = "⚠️ أنت حالياً في وضع عدم الاتصال (Offline) — البيانات المحفوظة محلياً متاحة.";
      document.body.appendChild(banner);
    }
    banner.style.display = "block";
  } else if (banner) {
    banner.style.display = "none";
  }
}

// Install Prompt Handling
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredPrompt = e;
  showInstallBanner();
});

function showInstallBanner() {
  if (document.getElementById("pwaInstallCard") || localStorage.getItem("pwaPromptDismissed")) return;

  const card = document.createElement("div");
  card.id = "pwaInstallCard";
  card.className = "pwa-install-card";
  card.innerHTML = `
    <div style="font-size:32px">⚡</div>
    <div style="flex:1">
      <div style="font-weight:800;font-size:0.95em">تثبيت التطبيق</div>
      <div style="font-size:0.8em;color:var(--color-text-muted)">احصل على وصول سريع بدون متصفح</div>
    </div>
    <button class="btn btn-sm" id="pwaInstallBtn">تثبيت 📲</button>
    <button class="btn btn-ghost btn-sm" id="pwaDismissBtn" style="padding:6px 10px">✕</button>
  `;
  document.body.appendChild(card);

  document.getElementById("pwaInstallBtn").onclick = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === "accepted") {
        card.remove();
      }
      deferredPrompt = null;
    }
  };

  document.getElementById("pwaDismissBtn").onclick = () => {
    card.remove();
    localStorage.setItem("pwaPromptDismissed", "true");
  };
}
