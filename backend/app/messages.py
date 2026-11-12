"""Texts the server writes for users: SMS messages and notifications.

They are saved in the database in the user's language, so each text
exists in Arabic and English. Error messages are NOT here: the API returns
an error code and the frontend shows the right text.
"""
from decimal import Decimal

TEXTS: dict[str, dict[str, str]] = {
    "otp_sms": {
        "en": "SudaPay: your verification code is {code}. It expires in {minutes} minutes. "
              "Never share this code with anyone.",
        "ar": "SudaPay: رمز التحقق الخاص بك هو {code}. صالح لمدة {minutes} دقائق. "
              "لا تشارك هذا الرمز مع أي شخص.",
    },
    "welcome_sms": {
        "en": "Welcome to SudaPay, {name}. Your wallet is ready. "
              "To check your balance by SMS send: BAL <PIN> to {shortcode}.",
        "ar": "مرحباً بك في SudaPay يا {name}. محفظتك جاهزة. "
              "لمعرفة رصيدك عبر SMS أرسل: BAL <PIN> إلى {shortcode}.",
    },
    "regmail_subject": {
        "en": "Your SudaPay email code",
        "ar": "رمز تأكيد بريدك في SudaPay",
    },
    "regmail_text": {
        "en": "SudaPay: your code to confirm this email is {code}. It expires in {minutes} minutes.\n\n"
              "If you did not create a SudaPay account, ignore this email.",
        "ar": "SudaPay: رمز تأكيد بريدك الإلكتروني هو {code}. صالح لمدة {minutes} دقائق.\n\n"
              "إذا لم تنشئ حساباً في SudaPay، تجاهل هذه الرسالة.",
    },
    "pwmail_subject": {
        "en": "Reset your SudaPay password",
        "ar": "استعادة كلمة مرور SudaPay",
    },
    "pwmail_text": {
        "en": "SudaPay: your code to reset your password is {code}. It expires in {minutes} minutes. "
              "You will also need your 6-digit PIN.\n\n"
              "If this was not you, ignore this email. Your password stays the same. "
              "SudaPay will never ask for your password or PIN.",
        "ar": "SudaPay: رمز استعادة كلمة المرور هو {code}. صالح لمدة {minutes} دقائق. "
              "ستحتاج أيضاً إلى رقمك السري المكوّن من 6 أرقام.\n\n"
              "إذا لم تكن أنت، تجاهل هذه الرسالة وستبقى كلمة المرور كما هي. "
              "SudaPay لن يطلب منك كلمة المرور أو الرقم السري أبداً.",
    },
    "pin_code_subject": {
        "en": "Your SudaPay code to change your PIN",
        "ar": "رمز SudaPay لتغيير الرقم السري",
    },
    "pin_code_text": {
        "en": "SudaPay: your code to set a new PIN is {code}. It expires in {minutes} minutes. "
              "If this was not you, change your password now.",
        "ar": "SudaPay: رمز تعيين رقم سري جديد هو {code}. صالح لمدة {minutes} دقائق. "
              "إذا لم تكن أنت، غيّر كلمة المرور فوراً.",
    },
    "password_changed": {
        "en": "SudaPay: your password was changed. If this was not you, contact SudaPay support now.",
        "ar": "SudaPay: تم تغيير كلمة المرور الخاصة بك. إذا لم تكن أنت، تواصل مع دعم SudaPay فوراً.",
    },
    "pin_changed": {
        "en": "SudaPay: your PIN was changed. If this was not you, contact SudaPay support now.",
        "ar": "SudaPay: تم تغيير رقمك السري. إذا لم تكن أنت، تواصل مع دعم SudaPay فوراً.",
    },
    "welcome_notification": {
        "en": "Welcome to SudaPay, {name}! Your identity is verified and a welcome balance "
              "of {amount} SDG was added to your wallet.",
        "ar": "مرحباً بك في SudaPay يا {name}! تم توثيق هويتك وإضافة رصيد ترحيبي "
              "بقيمة {amount} جنيه إلى محفظتك.",
    },
    # ----- money notifications: "<type>_sent" goes to the sender, "<type>_received" to the receiver
    "phone_transfer_sent": {
        "en": "You sent {amount} SDG to {name}.",
        "ar": "قمت بتحويل {amount} جنيه إلى {name}.",
    },
    "phone_transfer_received": {
        "en": "You received {amount} SDG from {name}.",
        "ar": "استلمت {amount} جنيه من {name}.",
    },
    "sms_transfer_sent": {
        "en": "You sent {amount} SDG to {name} by SMS.",
        "ar": "قمت بتحويل {amount} جنيه إلى {name} عبر SMS.",
    },
    "sms_transfer_received": {
        "en": "You received {amount} SDG from {name} (SMS transfer).",
        "ar": "استلمت {amount} جنيه من {name} (تحويل عبر SMS).",
    },
    "qr_payment_sent": {
        "en": "You paid {amount} SDG to {name}.",
        "ar": "دفعت {amount} جنيه إلى {name}.",
    },
    "qr_payment_received": {
        "en": "You received a QR payment of {amount} SDG from {name}.",
        "ar": "استلمت دفعة QR بقيمة {amount} جنيه من {name}.",
    },
    "cash_reload_sent": {
        "en": "Voucher redeemed: {amount} SDG reloaded to {name}.",
        "ar": "تم استخدام قسيمة: شحن {amount} جنيه إلى {name}.",
    },
    "cash_reload_received": {
        "en": "Cash Reload successful: {amount} SDG was added to your wallet.",
        "ar": "تم الشحن النقدي بنجاح: أضيف {amount} جنيه إلى محفظتك.",
    },
    "bill_payment_sent": {
        "en": "You paid a bill of {amount} SDG to {name}.",
        "ar": "دفعت فاتورة بقيمة {amount} جنيه إلى {name}.",
    },
    "bill_payment_received": {
        "en": "Bill payment of {amount} SDG received from {name}.",
        "ar": "استلام دفع فاتورة بقيمة {amount} جنيه من {name}.",
    },
    "airtime_topup_sent": {
        "en": "Airtime top-up of {amount} SDG ({name}) was successful.",
        "ar": "تم شحن رصيد اتصال بقيمة {amount} جنيه ({name}) بنجاح.",
    },
    "airtime_topup_received": {
        "en": "Airtime sale of {amount} SDG to {name}.",
        "ar": "بيع رصيد اتصال بقيمة {amount} جنيه إلى {name}.",
    },
    "request_payment_sent": {
        "en": "You paid {name}'s request of {amount} SDG.",
        "ar": "دفعت طلب {name} بقيمة {amount} جنيه.",
    },
    "request_payment_received": {
        "en": "{name} paid your request of {amount} SDG.",
        "ar": "دفع {name} طلبك بقيمة {amount} جنيه.",
    },
    # ----- requests (no money moves yet)
    "request_new": {
        "en": "{name} is asking you to pay {amount} SDG.{note}",
        "ar": "يطلب منك {name} دفع {amount} جنيه.{note}",
    },
    "request_declined": {
        "en": "{name} declined your request of {amount} SDG.",
        "ar": "رفض {name} طلبك بقيمة {amount} جنيه.",
    },
    "request_cancelled": {
        "en": "{name} cancelled the request of {amount} SDG.",
        "ar": "ألغى {name} طلب الدفع بقيمة {amount} جنيه.",
    },
    # ----- SMS replies (short, like real mobile money)
    "sms_sent": {
        "en": "SudaPay: You sent {amount} SDG to {name}. Balance: {balance} SDG. Ref: {ref}",
        "ar": "SudaPay: تم تحويل {amount} جنيه إلى {name}. رصيدك: {balance} جنيه. المرجع: {ref}",
    },
    "sms_received": {
        "en": "SudaPay: You received {amount} SDG from {name}. Balance: {balance} SDG. Ref: {ref}",
        "ar": "SudaPay: استلمت {amount} جنيه من {name}. رصيدك: {balance} جنيه. المرجع: {ref}",
    },
    "sms_balance": {
        "en": "SudaPay: Your balance is {balance} SDG.",
        "ar": "SudaPay: رصيدك الحالي {balance} جنيه.",
    },
    "sms_help": {
        "en": "SudaPay commands: SEND <amount> <phone> <PIN> to send money. BAL <PIN> for balance.",
        "ar": "أوامر SudaPay: SEND <المبلغ> <الرقم> <PIN> للتحويل. BAL <PIN> لمعرفة الرصيد.",
    },
    "sms_error": {
        "en": "SudaPay: {reason}",
        "ar": "SudaPay: {reason}",
    },
    "fee_note": {
        "en": " Fee: {fee} SDG.",
        "ar": " الرسوم: {fee} جنيه.",
    },
}


# Short reasons for failed SMS commands (error code -> text)
SMS_ERRORS: dict[str, dict[str, str]] = {
    "NOT_REGISTERED": {"en": "This number has no SudaPay account. Register in the app first.",
                       "ar": "هذا الرقم ليس لديه حساب SudaPay. سجّل في التطبيق أولاً."},
    "BAD_FORMAT": {"en": "Wrong format. Send HELP to see the commands.",
                   "ar": "صيغة غير صحيحة. أرسل HELP لمعرفة الأوامر."},
    "INSUFFICIENT_BALANCE": {"en": "Your balance is not enough.", "ar": "رصيدك غير كافٍ."},
    "PIN_INVALID": {"en": "Wrong PIN. {attempts_left} tries left.",
                    "ar": "الرقم السري غير صحيح. تبقّت {attempts_left} محاولات."},
    "PIN_LOCKED": {"en": "PIN locked after 5 wrong tries. Try again later.",
                   "ar": "تم قفل الرقم السري بعد 5 محاولات خاطئة. حاول لاحقاً."},
    "RECIPIENT_NOT_FOUND": {"en": "No SudaPay account uses that number.",
                            "ar": "لا يوجد حساب SudaPay بهذا الرقم."},
    "INVALID_PHONE": {"en": "The phone number is not valid.", "ar": "رقم الهاتف غير صحيح."},
    "CANNOT_SEND_TO_SELF": {"en": "You cannot send money to yourself.",
                            "ar": "لا يمكنك التحويل لنفسك."},
    "AMOUNT_TOO_SMALL": {"en": "The amount is too small.", "ar": "المبلغ أقل من الحد الأدنى."},
    "AMOUNT_TOO_LARGE": {"en": "The amount is too large.", "ar": "المبلغ أكبر من الحد الأعلى."},
    "INVALID_AMOUNT": {"en": "The amount is not valid.", "ar": "المبلغ غير صحيح."},
    "DAILY_LIMIT_EXCEEDED": {"en": "This is over your daily limit.", "ar": "تجاوزت الحد اليومي."},
    "WALLET_FROZEN": {"en": "Your wallet is frozen. Contact support.",
                      "ar": "محفظتك مجمّدة. تواصل مع الدعم."},
    "RECIPIENT_UNAVAILABLE": {"en": "The recipient cannot receive money now.",
                              "ar": "المستلم لا يمكنه استلام أموال الآن."},
    "_default": {"en": "The request could not be completed. No money was moved.",
                 "ar": "تعذّر إتمام الطلب. لم يتم خصم أي مبلغ."},
}


def sms_error(code: str, lang: str, **values) -> str:
    lang = lang if lang in ("ar", "en") else "ar"
    reason = SMS_ERRORS.get(code, SMS_ERRORS["_default"])[lang].format(**values)
    return t("sms_error", lang, reason=reason)


def money(amount: Decimal | int | float) -> str:
    """12500 -> '12,500.00'"""
    return f"{Decimal(amount):,.2f}"


def t(key: str, lang: str, **values) -> str:
    """Get a text in 'ar' or 'en' and fill in the {values}."""
    lang = lang if lang in ("ar", "en") else "ar"
    return TEXTS[key][lang].format(**values)
