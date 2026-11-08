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
    "fee_note": {
        "en": " Fee: {fee} SDG.",
        "ar": " الرسوم: {fee} جنيه.",
    },
}


def money(amount: Decimal | int | float) -> str:
    """12500 -> '12,500.00'"""
    return f"{Decimal(amount):,.2f}"


def t(key: str, lang: str, **values) -> str:
    """Get a text in 'ar' or 'en' and fill in the {values}."""
    lang = lang if lang in ("ar", "en") else "ar"
    return TEXTS[key][lang].format(**values)
