// ─── useHardwareBack ───────────────────────────────────────────────
// Subscribes to the remote's Back key while the calling screen is mounted.
// Return true from the handler to consume the press; false lets the system
// handle it (leave the app). A visible RN Modal gets Back first through its
// own onRequestClose, so screens need not special-case one.

import { useEffect, useRef } from "react";
import { BackHandler } from "react-native";

export function useHardwareBack(handler: () => boolean): void {
  // The latest handler, so the subscription is made once per mount rather
  // than on every render.
  const handlerRef = useRef(handler);
  handlerRef.current = handler;

  useEffect(() => {
    const subscription = BackHandler.addEventListener("hardwareBackPress", () =>
      handlerRef.current(),
    );
    return () => subscription.remove();
  }, []);
}
