import { useCallback, useEffect, useState } from "react";

/** Seconds left until a moment in time. restart(seconds) starts again. */
export function useCountdown(initialSeconds = 0) {
  const [endAt, setEndAt] = useState(() => Date.now() + initialSeconds * 1000);
  const [left, setLeft] = useState(initialSeconds);

  useEffect(() => {
    const tick = () => setLeft(Math.max(0, Math.ceil((endAt - Date.now()) / 1000)));
    tick();
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, [endAt]);

  const restart = useCallback((seconds: number) => setEndAt(Date.now() + seconds * 1000), []);
  return [left, restart] as const;
}

/** 287 -> "4:47" */
export function mmss(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}
