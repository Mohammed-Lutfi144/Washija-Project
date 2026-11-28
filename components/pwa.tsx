"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Download, X } from "lucide-react";

/** يسجّل Service Worker صفحة «لا يوجد اتصال» (public/sw.js). في الإنتاج فقط. */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
  }, []);
  return null;
}

/* ============================ شريط «ثبّت التطبيق» ============================ */

const TWA_KEY = "wsh_in_app";
const DISMISS_KEY = "wsh_install_dismissed";

type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
let deferred: InstallPrompt | null = null;
const listeners = new Set<() => void>();
if (typeof window !== "undefined") {
  // يُلتقط مبكرًا (قبل ظهور الشريط) لأن Chrome يطلقه مرة واحدة
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as InstallPrompt;
    listeners.forEach((l) => l());
  });
}

/** داخل التطبيق؟ (TWA يفتح أول صفحة بـ referrer من android-app://، والتطبيق المثبّت يعمل standalone) */
function inApp(): boolean {
  try {
    if (document.referrer.startsWith("android-app://")) sessionStorage.setItem(TWA_KEY, "1");
    if (sessionStorage.getItem(TWA_KEY)) return true;
  } catch {}
  return window.matchMedia("(display-mode: standalone)").matches || window.matchMedia("(display-mode: fullscreen)").matches;
}

function snapshot(): string {
  if (!/Android/i.test(navigator.userAgent) || inApp()) return "hidden";
  try {
    if (localStorage.getItem(DISMISS_KEY)) return "hidden";
  } catch {}
  return deferred ? "prompt" : "manual";
}

const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => listeners.delete(cb);
};

/**
 * «ثبّت تطبيق وَشيجة»: يظهر على أندرويد فقط، خارج التطبيق، حتى يُغلق.
 * إن أتاح Chrome التثبيت يظهر زر «تثبيت»، وإلا إرشاد من قائمة المتصفح.
 */
export function InstallAppBanner({ className = "" }: { className?: string }) {
  const state = useSyncExternalStore(subscribe, snapshot, () => "hidden");
  const [closed, setClosed] = useState(false);
  if (state === "hidden" || closed) return null;

  const close = () => {
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {}
    setClosed(true);
  };
  const install = async () => {
    if (!deferred) return;
    await deferred.prompt();
    const { outcome } = await deferred.userChoice;
    deferred = null;
    if (outcome === "accepted") close();
    else listeners.forEach((l) => l());
  };

  return (
    <div role="region" aria-label="تثبيت التطبيق" className={`flex items-center gap-3 rounded-xl border border-border bg-surface p-3 shadow-sm ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/icon-192.png" alt="" width={40} height={40} className="h-10 w-10 shrink-0 rounded-lg" />
      <div className="min-w-0 flex-1 text-sm leading-relaxed">
        <p className="font-semibold">ثبّت تطبيق وَشيجة</p>
        <p className="text-muted">
          {state === "prompt" ? "افتحوا يوم طفلكم من أيقونة على الشاشة الرئيسية." : "من قائمة المتصفح ⋮ اختاروا «تثبيت التطبيق»."}
        </p>
      </div>
      {state === "prompt" && (
        <button type="button" onClick={install} className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg bg-primary px-3 text-sm font-medium text-white hover:bg-primary-hover">
          <Download className="h-4 w-4" aria-hidden />
          تثبيت
        </button>
      )}
      <button type="button" onClick={close} aria-label="إغلاق" className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted hover:bg-primary-soft">
        <X className="h-4 w-4" aria-hidden />
      </button>
    </div>
  );
}
