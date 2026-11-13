/* Every backend endpoint as a typed function. Pages only call these. */
import { api, newClientRef } from "./client";
import type {
  AdminStats, AdminUser, AgentSummary, Biller, MoneyRequest, NotificationPage, Notification, OtpRequestOut,
  Overview, QrOut, QrResolveOut, RecentRecipient, Recipient, RegistrationTokenOut, SmsMessage, TokenOut,
  TransactionDetail, TransactionItem, TransactionPage, TxType, User, Voucher, Wallet, Contact, ContactsOverview,
} from "./types";

export type RegisterBody = {
  registration_token: string;
  full_name: string;
  email: string;
  date_of_birth: string;
  password: string;
  nationality: string;
  id_type: "passport" | "national_id";
  pin: string;
  language: "ar" | "en";
  email_token?: string;
  kyc_skipped?: boolean;
};

export const authApi = {
  requestOtp: (phone: string, language: "ar" | "en") =>
    api<OtpRequestOut>("/auth/otp/request", { body: { phone, language } }),
  verifyOtp: (phone: string, code: string) =>
    api<RegistrationTokenOut>("/auth/otp/verify", { body: { phone, code } }),
  register: (body: RegisterBody) => api<TokenOut>("/auth/register", { body }),
  login: (phone: string, password: string) => api<TokenOut>("/auth/login", { body: { phone, password } }),
  refresh: () => api<TokenOut>("/auth/refresh", { method: "POST" }),
  verifyPin: (pin: string) => api<{ valid: boolean }>("/auth/pin/verify", { body: { pin } }),
  device: () => api<{ device_token: string; expires_in: number }>("/auth/device", { method: "POST" }),
  pinLogin: (device_token: string, pin: string) => api<TokenOut>("/auth/pin-login", { body: { device_token, pin } }),
  deleteAccount: (password: string, pin: string) => api<{ ok: boolean }>("/auth/account/delete", { body: { password, pin } }),
  appInfo: () => api<{ maintenance: boolean; support_email: string | null; allow_kyc_skip: boolean; version: string }>("/app/info"),
  // forgot password: 1) code by SMS  2) check code  3) PIN + new password
  forgotEmail: (email: string) => api<{ ok: boolean }>("/auth/password/forgot-email", { body: { email } }),
  // registration: a code to the email
  emailRequest: (registration_token: string, email: string, language: "ar" | "en") =>
    api<{ email_sent: boolean; expires_in: number }>("/auth/email/request", { body: { registration_token, email, language } }),
  emailVerify: (registration_token: string, email: string, code: string) =>
    api<{ email_token: string; expires_in: number }>("/auth/email/verify", { body: { registration_token, email, code } }),
  // forgot password: the code from the email
  forgotEmailVerify: (email: string, code: string) =>
    api<{ reset_token: string; expires_in: number }>("/auth/password/email-verify", { body: { email, code } }),
  forgot: (phone: string) => api<{ ok: boolean }>("/auth/password/forgot", { body: { phone } }),
  forgotVerify: (phone: string, code: string) =>
    api<{ reset_token: string; expires_in: number }>("/auth/password/verify", { body: { phone, code } }),
  resetPassword: (reset_token: string, pin: string, new_password: string) =>
    api<{ ok: boolean }>("/auth/password/reset", { body: { reset_token, pin, new_password } }),
  changePassword: (current_password: string, new_password: string) =>
    api<{ ok: boolean }>("/auth/password/change", { body: { current_password, new_password } }),
  pinForgot: (password: string) => api<{ email_sent: boolean; email_hint: string }>("/auth/pin/forgot", { body: { password } }),
  pinReset: (code: string, new_pin: string) => api<{ ok: boolean }>("/auth/pin/reset", { body: { code, new_pin } }),
  changePin: (current_pin: string, new_pin: string) =>
    api<{ ok: boolean }>("/auth/pin/change", { body: { current_pin, new_pin } }),
};

export const usersApi = {
  me: () => api<User>("/users/me"),
  setLanguage: (language: "ar" | "en") => api<User>("/users/me/language", { method: "PATCH", body: { language } }),
  lookup: (phone: string) => api<Recipient>("/users/lookup", { query: { phone } }),
};

/** Transfer screen: search, phone contacts (only SudaPay users are saved), favourites */
export const contactsApi = {
  overview: () => api<ContactsOverview>("/contacts"),
  search: (q: string) => api<Contact[]>("/contacts/search", { query: { q } }),
  match: (contacts: { name: string; phones: string[] }[]) => api<Contact[]>("/contacts/match", { body: { contacts } }),
  remove: (userId: string) => api<{ ok: boolean }>(`/contacts/${userId}`, { method: "DELETE" }),
  star: (userId: string) => api<{ ok: boolean }>(`/contacts/${userId}/favourite`, { method: "PUT" }),
  unstar: (userId: string) => api<{ ok: boolean }>(`/contacts/${userId}/favourite`, { method: "DELETE" }),
};

export const walletApi = {
  get: () => api<Wallet>("/wallet"),
  overview: () => api<Overview>("/wallet/overview"),
};

export const transferApi = {
  sendByPhone: (b: { phone: string; amount: string; pin: string; note?: string }, clientRef = newClientRef()) =>
    api<TransactionDetail>("/transfers/phone", { body: { ...b, note: b.note || null, client_ref: clientRef } }),
  recentRecipients: () => api<RecentRecipient[]>("/transfers/recent-recipients"),
};

export const txApi = {
  list: (q: { limit?: number; before?: string | null; type?: TxType | null; direction?: "in" | "out" | null } = {}) =>
    api<TransactionPage>("/transactions", { query: q }),
  get: (id: string) => api<TransactionDetail>(`/transactions/${id}`),
};

export const notificationsApi = {
  list: (limit = 50) => api<NotificationPage>("/notifications", { query: { limit } }),
  unreadCount: () => api<{ unread_count: number }>("/notifications/unread-count"),
  markRead: (id: string) => api<Notification>(`/notifications/${id}/read`, { method: "POST" }),
  markAllRead: () => api<{ unread_count: number }>("/notifications/read-all", { method: "POST" }),
};

export const qrApi = {
  my: (amount?: string | null) => api<QrOut>("/qr/my", { body: { amount: amount || null } }),
  merchant: () => api<QrOut>("/qr/merchant"),
  resolve: (payload: string) => api<QrResolveOut>("/qr/resolve", { body: { payload } }),
  pay: (b: { payload: string; amount?: string | null; pin: string; note?: string }, clientRef = newClientRef()) =>
    api<TransactionDetail>("/qr/pay", { body: { ...b, amount: b.amount || null, note: b.note || null, client_ref: clientRef } }),
  // Pay at shop: the customer shows this code, the shop scans it
  payCode: (pin: string) => api<{ payload: string; expires_in: number }>("/qr/paycode", { body: { pin } }),
  collect: (b: { payload: string; amount: string }, clientRef = newClientRef()) =>
    api<TransactionDetail>("/qr/collect", { body: { ...b, client_ref: clientRef } }),
};

export const reloadApi = {
  redeem: (serial: string) => api<TransactionDetail>("/reload/redeem", { body: { serial } }),
  agentSummary: () => api<AgentSummary>("/agent/summary"),
  issue: (amount: string, pin: string) => api<Voucher>("/agent/vouchers", { body: { amount, pin } }),
};

export const billsApi = {
  billers: (category?: string) => api<Biller[]>("/bills/billers", { query: { category } }),
  pay: (b: { biller_code: string; reference: string; amount: string; pin: string }, clientRef = newClientRef()) =>
    api<TransactionDetail>("/bills/pay", { body: { ...b, client_ref: clientRef } }),
  airtime: (b: { operator_code: string; phone: string; amount: string; pin: string }, clientRef = newClientRef()) =>
    api<TransactionDetail>("/bills/airtime", { body: { ...b, client_ref: clientRef } }),
};

export const requestsApi = {
  create: (b: { phone: string; amount: string; note?: string }) =>
    api<MoneyRequest>("/requests", { body: { ...b, note: b.note || null } }),
  split: (b: { phones: string[]; total_amount: string; include_me: boolean; note?: string }) =>
    api<MoneyRequest[]>("/requests/split", { body: { ...b, note: b.note || null } }),
  list: (box: "incoming" | "outgoing", status?: string) =>
    api<MoneyRequest[]>("/requests", { query: { box, status } }),
  pay: (id: string, pin: string, clientRef = newClientRef()) =>
    api<TransactionDetail>(`/requests/${id}/pay`, { body: { pin, client_ref: clientRef } }),
  decline: (id: string) => api<MoneyRequest>(`/requests/${id}/decline`, { method: "POST" }),
  cancel: (id: string) => api<MoneyRequest>(`/requests/${id}/cancel`, { method: "POST" }),
};

export const smsApi = {
  send: (from_phone: string, body: string) => api<{ reply: string }>("/sms/inbound", { body: { from_phone, body } }),
  inbox: (phone: string) => api<SmsMessage[]>("/sms/inbox", { query: { phone } }),
  shortcode: () => api<{ shortcode: string }>("/sms/shortcode"),
};

export const adminApi = {
  stats: () => api<AdminStats>("/admin/stats"),
  users: (search?: string) => api<AdminUser[]>("/admin/users", { query: { search } }),
  freeze: (id: string) => api<unknown>(`/admin/users/${id}/freeze`, { method: "POST" }),
  unfreeze: (id: string) => api<unknown>(`/admin/users/${id}/unfreeze`, { method: "POST" }),
  setRole: (id: string, role: "customer" | "agent", is_merchant = false) =>
    api<unknown>(`/admin/users/${id}/role`, { body: { role, is_merchant } }),
  transactions: () => api<TransactionItem[]>("/admin/transactions"),
};
