/* Shapes of the API responses (same as the backend pydantic schemas).
   Money values are strings like "1500.00". Dates are ISO strings. */

export type Role = "customer" | "agent" | "admin" | "system" | "biller";

export type User = {
  user_id: string;
  phone_number: string;
  phone_local: string;
  full_name: string;
  email: string;
  date_of_birth: string;
  nationality: string;
  id_type: "passport" | "national_id";
  language: "ar" | "en";
  is_verified: boolean;
  is_merchant: boolean;
  role: Role;
  created_at: string;
};

export type TokenOut = { access_token: string; token_type: string; expires_in: number; user: User };
export type OtpRequestOut = { message: string; expires_in: number; resend_in: number };
export type RegistrationTokenOut = { registration_token: string; expires_in: number };

export type Wallet = { wallet_id: string; balance: string; currency: string; is_active: boolean; updated_at: string };

export type TxType =
  | "phone_transfer" | "qr_payment" | "sms_transfer" | "cash_reload"
  | "bill_payment" | "airtime_topup" | "request_payment";

export type TransactionItem = {
  transaction_id: string;
  reference: string;
  type: TxType;
  status: "completed" | "pending" | "failed";
  direction: "in" | "out";
  amount: string;
  fee: string;
  counterpart_name: string;
  counterpart_phone: string;
  counterpart_is_merchant: boolean;
  note: string | null;
  created_at: string;
};

export type TransactionDetail = TransactionItem & {
  sender_name: string;
  sender_phone: string;
  receiver_name: string;
  receiver_phone: string;
  net_amount: string;
  balance_after: string | null;
};

export type TransactionPage = { items: TransactionItem[]; next_before: string | null };
export type Overview = { wallet: Wallet; recent_transactions: TransactionItem[]; unread_notifications: number };
export type Recipient = { full_name: string; phone_local: string; is_merchant: boolean };
export type RecentRecipient = { full_name: string; phone_local: string; last_sent_at: string };
/** A person on the Transfer screen. name = as saved in my phone, or the SudaPay name. */
export type Contact = {
  user_id: string; name: string; phone_local: string; phone_masked: string;
  is_merchant: boolean; is_contact: boolean; is_favourite: boolean;
};
export type ContactsOverview = { favourites: Contact[]; contacts: Contact[]; recent: Contact[] };

export type Notification = {
  notification_id: string;
  transaction_id: string | null;
  message: string;
  is_read: boolean;
  created_at: string;
};
export type NotificationPage = { items: Notification[]; unread_count: number };

export type QrOut = {
  payload: string; amount: string | null; expires_at: string; expires_in: number;
  owner_name: string; is_merchant: boolean;
};
export type QrResolveOut = { name: string; is_merchant: boolean; amount: string | null; expires_at: string };

export type Voucher = {
  voucher_id: string; serial_code: string; serial_display: string; amount: string;
  status: "active" | "redeemed" | "expired"; expires_at: string; redeemed_at: string | null; created_at: string;
};
export type AgentSummary = { float_balance: string; outstanding: string; available: string; vouchers: Voucher[] };

export type SmsMessage = { sms_id: string; direction: "in" | "out"; body: string; created_at: string };

export type Biller = {
  code: string; name_en: string; name_ar: string;
  category: "electricity" | "water" | "telecom" | "internet" | "tv" | "education" | "government";
  reference_label_en: string; reference_label_ar: string; reference_pattern: string;
};

export type MoneyRequest = {
  request_id: string; direction: "incoming" | "outgoing";
  counterpart_name: string; counterpart_phone: string; amount: string; note: string | null;
  status: "pending" | "paid" | "declined" | "cancelled" | "expired";
  group_id: string | null; transaction_id: string | null; expires_at: string; created_at: string;
};

export type AdminStats = {
  users: number; merchants: number; agents: number; frozen_wallets: number;
  customer_money: string; agent_float: string; revenue_balance: string;
  transactions_today: number; volume_today: string; fees_total: string; by_type_today: Record<string, number>;
};
export type AdminUser = {
  user_id: string; full_name: string; phone_local: string; email: string; role: Role;
  is_merchant: boolean; is_verified: boolean; wallet_active: boolean; balance: string; created_at: string;
};
