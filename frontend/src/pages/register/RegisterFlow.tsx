/* Registration: 8 steps that share one state.
   1 phone, 2 SMS code, 3 personal info, 4 email code, 5 identity, 6 ID photo, 7 selfie
   (or "Skip for now"), (simulated verification), 8 PIN, then the account is created.
   "Back" always goes ONE step back; a step that is already done shows "confirmed".
   The state is saved in sessionStorage so a page reload does not lose it,
   EXCEPT the password, which stays in memory only (asked again after a reload). */
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Navigate, Route, Routes } from "react-router";

import { session } from "../../lib/storage";
import EmailStep from "./EmailStep";
import IdPhotoStep from "./IdPhotoStep";
import IdentityStep from "./IdentityStep";
import OtpStep from "./OtpStep";
import PersonalStep from "./PersonalStep";
import PhoneStep from "./PhoneStep";
import PinStep from "./PinStep";
import SelfieStep from "./SelfieStep";
import { Verified, Verifying } from "./VerifyStep";
import WalletReady from "./WalletReady";

export type RegData = {
  phone: string;               // 0912345678
  registrationToken: string;   // from the OTP step
  otpSentAt: number;           // ms, for the countdowns
  fullName: string;
  email: string;
  dob: string;                 // yyyy-mm-dd
  password: string;            // memory only
  nationality: string;
  idType: "national_id" | "passport" | "";
  photosDone: boolean;
  selfieDone: boolean;
  kycSkipped: boolean;         // "Skip for now" on the ID photo or selfie step
  emailToken: string;          // the email was confirmed with the code
  emailFor: string;            // the email the code / token is for
  emailSentAt: number;         // ms, for the countdowns
};

const EMPTY: RegData = {
  phone: "", registrationToken: "", otpSentAt: 0, fullName: "", email: "", dob: "", password: "",
  nationality: "Sudanese", idType: "", photosDone: false, selfieDone: false, kycSkipped: false,
  emailToken: "", emailFor: "", emailSentAt: 0,
};
const KEY = "sp.register";
// The password is never written to storage. It stays here (memory) while the app is open,
// so leaving the steps and coming back does not lose it. A page reload forgets it.
let passwordMemory = "";

type Ctx = { data: RegData; update: (patch: Partial<RegData>) => void; reset: () => void };
const RegContext = createContext<Ctx | null>(null);

export function useReg(): Ctx {
  const ctx = useContext(RegContext);
  if (!ctx) throw new Error("useReg must be used inside RegisterFlow");
  return ctx;
}

function RegProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<RegData>(() => {
    try {
      return { ...EMPTY, ...JSON.parse(session.get(KEY) ?? "{}"), password: passwordMemory };
    } catch {
      return EMPTY;
    }
  });

  useEffect(() => {
    const { password: _skip, ...safe } = data; // never save the password
    void _skip;
    session.set(KEY, JSON.stringify(safe));
  }, [data]);

  const update = useCallback((patch: Partial<RegData>) => {
    if (patch.password !== undefined) passwordMemory = patch.password;
    setData((d) => ({ ...d, ...patch }));
  }, []);
  const reset = useCallback(() => { session.remove(KEY); passwordMemory = ""; setData(EMPTY); }, []);
  const value: Ctx = { data, update, reset };
  return <RegContext.Provider value={value}>{children}</RegContext.Provider>;
}

/** Sends the user back to the first step they have not finished. */
function Need({ ok, to, children }: { ok: boolean; to: string; children: ReactNode }) {
  return ok ? <>{children}</> : <Navigate to={to} replace />;
}

function Steps() {
  const { data: d } = useReg();
  const hasPhone = !!d.phone && !!d.otpSentAt;
  const verified = !!d.registrationToken;
  // the password is asked again at the PIN step if a page reload forgot it
  const personal = verified && !!d.fullName && !!d.email && !!d.dob;
  const emailOk = personal && !!d.emailToken && d.emailFor === d.email;
  const identity = emailOk && !!d.idType;
  return (
    <Routes>
      <Route path="phone" element={<PhoneStep />} />
      <Route path="otp" element={<Need ok={hasPhone} to="/register/phone"><OtpStep /></Need>} />
      <Route path="personal" element={<Need ok={verified} to="/register/phone"><PersonalStep /></Need>} />
      <Route path="email" element={<Need ok={personal} to="/register/personal"><EmailStep /></Need>} />
      <Route path="identity" element={<Need ok={emailOk} to="/register/email"><IdentityStep /></Need>} />
      <Route path="id-photo" element={<Need ok={identity} to="/register/identity"><IdPhotoStep /></Need>} />
      <Route path="selfie" element={<Need ok={identity && d.photosDone} to="/register/id-photo"><SelfieStep /></Need>} />
      <Route path="verifying" element={<Need ok={d.selfieDone} to="/register/selfie"><Verifying /></Need>} />
      <Route path="verified" element={<Need ok={d.selfieDone} to="/register/selfie"><Verified /></Need>} />
      <Route path="pin" element={<Need ok={d.selfieDone && personal} to="/register/personal"><PinStep /></Need>} />
      <Route path="done" element={<WalletReady />} />
      <Route path="*" element={<Navigate to="phone" replace />} />
    </Routes>
  );
}

export default function RegisterFlow() {
  return (
    <RegProvider>
      <Steps />
    </RegProvider>
  );
}
