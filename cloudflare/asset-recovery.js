// 静的 HTML の先頭で実行。React が画面を引き継ぐ前に自分を取り除く。
(() => {
  document.currentScript.remove();
  const failed = new Set();
  let interacted = false;
  const markInteraction = () => { interacted = true; };
  function onError({ target }) {
    const url = target instanceof HTMLScriptElement ? target.src
      : target instanceof HTMLLinkElement && target.rel === "stylesheet" ? target.href : "";
    if (url.startsWith(location.origin + "/_next/static/")) failed.add(url);
  }
  window.addEventListener("error", onError, true);
  window.addEventListener("pointerdown", markInteraction, true);
  window.addEventListener("keydown", markInteraction, true);
  window.addEventListener("load", async () => {
    window.removeEventListener("error", onError, true);
    try {
      await recover();
    } finally {
      window.removeEventListener("pointerdown", markInteraction, true);
      window.removeEventListener("keydown", markInteraction, true);
    }
  }, { once: true });

  async function recover() {
    // 連続失敗時やストレージが使えない場合は手動で再試行できるようにする。
    const key = "bodopa:asset-retry";
    if (!failed.size) {
      try { sessionStorage.removeItem(key); } catch {}
      return;
    }
    if (interacted) return;
    try {
      if (navigator.onLine && !sessionStorage.getItem(key)) {
        sessionStorage.setItem(key, "1");
        // WebKit が再読み込み後も失敗したスクリプトを使い回す場合がある。
        // 旧版の URL が既に消えていても、ページ本体は最新版を取り直す。
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 3000);
        await Promise.allSettled(Array.from(failed, url =>
          fetch(url, { cache: "reload", signal: controller.signal })
        ));
        clearTimeout(timer);
        if (!interacted) location.reload();
        return;
      }
    } catch {}
    const en = document.documentElement.lang === "en";
    const dialog = document.createElement("dialog");
    const message = document.createElement("p");
    message.textContent = en ? "Some files failed to load." : "ページの一部を読み込めませんでした。";
    const button = document.createElement("button");
    button.textContent = en ? "Reload" : "再読み込み";
    button.className = "btn-primary btn-md";
    button.style.minHeight = "44px";
    button.onclick = () => location.reload();
    dialog.className = "rounded-2xl bg-surface-raised p-4 text-fg space-y-4";
    dialog.append(message, button);
    document.body.append(dialog);
    dialog.showModal();
  }
})();
