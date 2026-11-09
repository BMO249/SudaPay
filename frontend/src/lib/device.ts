/* A remembered phone: after the first login the app keeps a device token,
   so next time the user only types the 6-digit PIN (like banking apps).
   The token alone is useless: the server also needs the PIN (5 wrong tries = locked),
   and it stops working when the password changes or the user logs out. */
import { storage } from "./storage";

const KEY = "sp.device";

export type Device = { token: string; name: string; phone: string };

export function getDevice(): Device | null {
  try {
    const d = JSON.parse(storage.get(KEY) ?? "null");
    return d && typeof d.token === "string" ? d : null;
  } catch {
    return null;
  }
}

export function saveDevice(d: Device): void {
  storage.set(KEY, JSON.stringify(d));
}

export function forgetDevice(): void {
  storage.remove(KEY);
}
