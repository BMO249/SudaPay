"""All SQLAlchemy models. They match docs/sudapay_schema.sql (v6).

The database tables are created from the SQL file, not from these models.
tests/test_models.py checks that both stay the same.
"""
from app.models.biller import BILLER_CATEGORIES, Biller
from app.models.contact import FavouriteRecipient, SavedContact
from app.models.money_request import REQUEST_STATUSES, MoneyRequest
from app.models.notification import Notification
from app.models.otp_code import OtpCode
from app.models.qr_code import QRCode
from app.models.reload_voucher import ReloadVoucher
from app.models.sms_message import SmsMessage
from app.models.transaction import TX_STATUSES, TX_TYPES, Transaction
from app.models.user import User
from app.models.wallet import Wallet

__all__ = [
    "User", "Wallet", "Transaction", "QRCode", "Notification", "OtpCode", "SmsMessage",
    "ReloadVoucher", "Biller", "MoneyRequest", "SavedContact", "FavouriteRecipient",
    "TX_TYPES", "TX_STATUSES", "BILLER_CATEGORIES", "REQUEST_STATUSES",
]
