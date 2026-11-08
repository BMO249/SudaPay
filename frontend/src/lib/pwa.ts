/* PWA helpers: register the service worker, install button, online status. */
import { useEffect, useState } from "react";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

let deferred: InstallEvent | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((fn) => fn());

let waitingWorker: ServiceWorker | null = null;

/** Call once at start. Only in the production build (in development it would cache old code). */
export function registerServiceWorker() {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault(); // we show our own button
    deferred = e as InstallEvent;
    notify();
  });
  window.addEventListener("appinstalled", () => { deferred = null; notify(); });

  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").then((reg) => {
      reg.addEventListener("updatefound", () => {
        const sw = reg.installing;
        sw?.addEventListener("statechange", () => {
          // a new version is installed while an old one is running
          if (sw.state === "installed" && navigator.serviceWorker.controller) {
            waitingWorker = sw;
            notify();
          }
        });
      });
    }).catch(() => { /* the app works without it */ });
    let reloading = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (!reloading) { reloading = true; window.location.reload(); }
    });
  });
}

function useNotify() {
  const [, setTick] = useState(0);
  useEffect(() => {
    const fn = () => setTick((n) => n + 1);
    listeners.add(fn);
    return () => { listeners.delete(fn); };
  }, []);
}

/** Install button: canInstall is true on Android / desktop Chrome / Edge. */
export function useInstall() {
  useNotify();
  const standalone = window.matchMedia?.("(display-mode: standalone)").matches;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  return {
    canInstall: !!deferred && !standalone,
    showIosHint: ios && !standalone,
    install: async () => {
      if (!deferred) return;
      await deferred.prompt();
      await deferred.userChoice;
      deferred = null;
      notify();
    },
  };
}

/** A new version is waiting: update() switches to it and reloads. */
export function useUpdate() {
  useNotify();
  return { ready: !!waitingWorker, update: () => waitingWorker?.postMessage("skip-waiting") };
}

export function useOnline() {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", off); };
  }, []);
  return online;
}
