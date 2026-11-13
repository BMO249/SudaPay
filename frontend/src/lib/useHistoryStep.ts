/* Steps inside one page (recipient -> amount -> PIN) that live in the browser history.
   So the phone's Back button or gesture goes ONE step back, like the Back button on the
   screen, instead of leaving the page. What was typed stays (the page is not reloaded).

   After a page reload the page starts at the first step again, because the data of the
   later steps (for example the scanned QR) is gone. */
import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";

type HistoryState = { step?: string; stepOwner?: string } & Record<string, unknown>;

export function useHistoryStep<T extends string>(steps: readonly T[]): [T, (next: T) => void] {
  const location = useLocation();
  const navigate = useNavigate();
  const [owner] = useState(() => Math.random().toString(36).slice(2)); // this page, while it is open
  const stack = useRef<T[]>([steps[0]]);                      // steps on the history, in order
  const state = (location.state ?? {}) as HistoryState;

  const step = state.stepOwner === owner && steps.includes(state.step as T) ? (state.step as T) : steps[0];
  // the phone's Back button removed entries: forget the steps after this one
  const at = stack.current.lastIndexOf(step);
  if (at >= 0) stack.current = stack.current.slice(0, at + 1);
  else stack.current = [steps[0]];

  // the newest values, so setStep can stay the same function (safe inside useCallback)
  const latest = useRef({ step, state, path: location.pathname + location.search });
  useEffect(() => { latest.current = { step, state, path: location.pathname + location.search }; });

  const setStep = useCallback((next: T) => {
    const now = latest.current;
    if (next === now.step) return;
    const back = stack.current.lastIndexOf(next);
    if (back >= 0) {
      navigate(-(stack.current.length - 1 - back)); // the same as the phone's Back button
      return;
    }
    stack.current = [...stack.current, next];
    latest.current = { ...now, step: next };
    navigate(now.path, { state: { ...now.state, step: next, stepOwner: owner } });
  }, [navigate, owner]);
  return [step, setStep];
}
