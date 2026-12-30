"use client";

import { useEffect } from "react";
import { keepDataWhenInstalled } from "@/lib/persist-storage";

export function RegisterSW() {
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && process.env.NEXT_PUBLIC_STATIC_SITE !== "1" && "serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
    void keepDataWhenInstalled();
  }, []);
  return null;
}
