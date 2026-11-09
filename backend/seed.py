"""Demo data for SudaPay.

Run (from the backend folder):
    .venv\\Scripts\\python.exe seed.py             demo people, vouchers and history
    .venv\\Scripts\\python.exe seed.py --no-demo   only what the system needs:
                                                the SudaPay revenue wallet and the billers

Safe to run many times: it only adds what is missing. It never deletes
anything and never changes accounts that already exist.

All demo accounts use:  password Demo1234   PIN 246810
"""
from datetime import datetime, timedelta, timezone
from decimal import Decimal

from sqlalchemy import func, select, update

from app.database import SessionLocal
from app.messages import money
from app.models import Biller, MoneyRequest, Notification, ReloadVoucher, Transaction, User, Wallet
from app.security import hash_secret, random_token
from app.services import qr_service, transfer_service
from app.services.notification_service import notify

PASSWORD = "Demo1234"
PIN = "246810"
NOW = datetime.now(timezone.utc)

# phone, name, email, role, is_merchant, language, start balance
PEOPLE = [
    ("+249100000000", "SudaPay Revenue", "revenue@sudapay.demo", "system", False, "en", "0"),
    ("+249900000000", "SudaPay Admin", "admin@sudapay.demo", "admin", False, "en", "0"),
    ("+249977777777", "Omdurman Souq Agent", "agent@sudapay.demo", "agent", False, "ar", "5000000"),
    ("+249911111111", "Ahmed Hassan", "ahmed@sudapay.demo", "customer", False, "ar", "25000"),
    ("+249922222222", "Fatima Osman", "fatima@sudapay.demo", "customer", False, "ar", "18000"),
    ("+249933333333", "Sara Babiker", "sara@sudapay.demo", "customer", False, "en", "12000"),
    ("+249944444444", "Mohammed Idris", "mohammed@sudapay.demo", "customer", False, "ar", "9000"),
    ("+249955555555", "Al-Amal Market", "alamal@sudapay.demo", "customer", True, "ar", "40000"),
    ("+249966666666", "Nile Pharmacy", "nile.pharmacy@sudapay.demo", "customer", True, "en", "30000"),
    # Malaysia
    ("+60122222222", "Aisha Rahman", "aisha@sudapay.demo", "customer", False, "en", "15000"),
]

# code, name_en, name_ar, category, label_en, label_ar, pattern
BILLERS = [
    ("ELEC", "Electricity (Prepaid)", "الكهرباء (الدفع المقدم)", "electricity",
     "Meter number", "رقم العداد", r"^\d{11}$"),
    ("WATER", "State Water Corporation", "هيئة مياه الولاية", "water",
     "Account number", "رقم الحساب", r"^\d{8,10}$"),
    ("NET", "Home Internet", "الإنترنت المنزلي", "internet",
     "Customer ID", "رقم المشترك", r"^\d{6,12}$"),
    ("TVSAT", "Satellite TV", "تلفزيون الأقمار الصناعية", "tv",
     "Card number", "رقم البطاقة", r"^\d{10,14}$"),
    # mobile operators: the pattern is for the full number (+249... Sudan, +60... Malaysia)
    ("ZAIN", "Zain", "زين", "telecom", "Phone number", "رقم الهاتف", r"^\+249[19]\d{8}$"),
    ("MTN", "MTN", "إم تي إن", "telecom", "Phone number", "رقم الهاتف", r"^\+249[19]\d{8}$"),
    ("SUDANI", "Sudani", "سوداني", "telecom", "Phone number", "رقم الهاتف", r"^\+249[19]\d{8}$"),
    ("MAXIS", "Maxis", "ماكسيس", "telecom", "Phone number", "رقم الهاتف", r"^\+60(11\d{8}|1[02-9]\d{7})$"),
    ("CELCOMDIGI", "CelcomDigi", "سيلكوم ديجي", "telecom", "Phone number", "رقم الهاتف", r"^\+60(11\d{8}|1[02-9]\d{7})$"),
    ("UMOBILE", "U Mobile", "يو موبايل", "telecom", "Phone number", "رقم الهاتف", r"^\+60(11\d{8}|1[02-9]\d{7})$"),
]

# fixed serials so the demo script can use them
VOUCHERS = [("4821773019562048", "5000"), ("7310582946103857", "10000"), ("1205938476120394", "2000")]


def get_or_create_user(s, phone, name, email, role, is_merchant, language, balance) -> tuple[User, bool]:
    user = s.scalar(select(User).where(User.phone_number == phone))
    if user:
        return user, False
    # system and biller accounts never log in: give them a random password
    password = PASSWORD if role not in ("system", "biller") else random_token()
    user = User(
        phone_number=phone, full_name=name, email=email, date_of_birth=datetime(1992, 5, 17).date(),
        nationality="Sudanese", id_type="national_id", password_hash=hash_secret(password),
        pin_hash=hash_secret(PIN), language=language, is_verified=True, is_merchant=is_merchant, role=role,
    )
    s.add(user)
    s.flush()
    s.add(Wallet(user_id=user.user_id, balance=Decimal(balance)))
    s.flush()
    return user, True


def seed_people(s) -> dict[str, User]:
    users = {}
    for row in PEOPLE:
        user, created = get_or_create_user(s, *row)
        users[row[1]] = user
        print(("  + " if created else "  = ") + f"{row[1]:<22} {row[0]}  ({row[3]})")
        if created and row[3] == "customer":
            notify(s, user, "welcome_notification", name=row[1].split(" ")[0], amount=money(row[6]))
    s.commit()
    return users


def seed_billers(s) -> None:
    for i, (code, en, ar, cat, l_en, l_ar, pattern) in enumerate(BILLERS):
        found = s.scalar(select(Biller).where(Biller.code == code))
        if found:
            if found.reference_pattern != pattern:  # older data: update the number rule
                found.reference_pattern = pattern
            print(f"  = biller {code}")
            continue
        user, _ = get_or_create_user(s, f"+2491000001{i:02d}", en, f"{code.lower()}@biller.sudapay.demo",
                                     "biller", True, "en", "0")
        s.add(Biller(wallet_id=user.wallet.wallet_id, code=code, name_en=en, name_ar=ar, category=cat,
                     reference_label_en=l_en, reference_label_ar=l_ar, reference_pattern=pattern))
        print(f"  + biller {code:<7} {en}")
    s.commit()


def seed_merchant_qrs(s, users) -> None:
    for name in ("Al-Amal Market", "Nile Pharmacy"):
        qr = qr_service.get_or_create_merchant_qr(s, users[name])
        print(f"  * {name:<16} QR: {qr.qr_code}")


def seed_vouchers(s, users) -> None:
    agent_wallet = users["Omdurman Souq Agent"].wallet.wallet_id
    for serial, amount in VOUCHERS:
        if s.scalar(select(ReloadVoucher).where(ReloadVoucher.serial_code == serial)):
            continue
        s.add(ReloadVoucher(serial_code=serial, amount=Decimal(amount), agent_wallet_id=agent_wallet,
                            expires_at=NOW + timedelta(days=30)))
        print(f"  + voucher {serial[:4]}-{serial[4:8]}-{serial[8:12]}-{serial[12:]}  {amount} SDG")
    s.commit()


def seed_history(s, users) -> None:
    ahmed = users["Ahmed Hassan"]
    has_history = s.scalar(
        select(func.count()).select_from(Transaction).where(
            (Transaction.sender_wallet_id == ahmed.wallet.wallet_id)
            | (Transaction.receiver_wallet_id == ahmed.wallet.wallet_id)
        )
    )
    if has_history:
        print("  = history already exists")
        return

    w = {name: u.wallet.wallet_id for name, u in users.items()}
    elec = s.scalar(select(Biller).where(Biller.code == "ELEC")).wallet_id
    zain = s.scalar(select(Biller).where(Biller.code == "ZAIN")).wallet_id

    # (days ago, hour, sender, receiver, amount, type, note, bill_reference)
    plan = [
        (28, 10, "Omdurman Souq Agent", "Ahmed Hassan", "5000", "cash_reload", None, "****7731"),
        (25, 13, "Ahmed Hassan", "Mohammed Idris", "2000", "phone_transfer", "Rent share", None),
        (22, 18, "Sara Babiker", "Ahmed Hassan", "3500", "phone_transfer", "Thank you!", None),
        (19, 9, "Ahmed Hassan", "Nile Pharmacy", "850", "qr_payment", None, None),
        (15, 20, "Ahmed Hassan", elec, "1500", "bill_payment", "Token: 4921-0038-1176-5520-9043", "04123456789"),
        (12, 11, "Fatima Osman", "Ahmed Hassan", "500", "phone_transfer", "Lunch", None),
        (9, 16, "Ahmed Hassan", "Al-Amal Market", "1240", "qr_payment", None, None),
        (6, 8, "Ahmed Hassan", zain, "200", "airtime_topup", None, "0911111111"),
        (4, 19, "Ahmed Hassan", "Fatima Osman", "750", "sms_transfer", None, None),
        (2, 12, "Mohammed Idris", "Ahmed Hassan", "1000", "phone_transfer", "Back with thanks", None),
        (1, 17, "Ahmed Hassan", "Al-Amal Market", "385.50", "qr_payment", None, None),
        (0, 9, "Fatima Osman", "Al-Amal Market", "620", "qr_payment", None, None),
    ]
    for days, hour, sender, receiver, amount, tx_type, note, ref in plan:
        tx = transfer_service.transfer(
            s, sender_wallet_id=w.get(sender, sender), receiver_wallet_id=w.get(receiver, receiver),
            amount=Decimal(amount), tx_type=tx_type, note=note, bill_reference=ref,
        )
        when = (NOW - timedelta(days=days)).replace(hour=hour, minute=(days * 7) % 60)
        if when > NOW:
            when = NOW - timedelta(minutes=30)
        s.execute(update(Transaction).where(Transaction.transaction_id == tx.transaction_id).values(created_at=when))
        # older notifications are already read
        s.execute(update(Notification).where(Notification.transaction_id == tx.transaction_id)
                  .values(created_at=when, is_read=days > 3))
    s.commit()
    print(f"  + {len(plan)} past transactions")


def seed_request(s, users) -> None:
    fatima, ahmed = users["Fatima Osman"], users["Ahmed Hassan"]
    exists = s.scalar(select(MoneyRequest).where(MoneyRequest.requester_id == fatima.user_id,
                                                 MoneyRequest.payer_id == ahmed.user_id))
    if exists:
        return
    s.add(MoneyRequest(requester_id=fatima.user_id, payer_id=ahmed.user_id, amount=Decimal("300"),
                       note="Taxi to the airport", expires_at=NOW + timedelta(days=7)))
    notify(s, ahmed, "request_new", name=fatima.full_name, amount=money(300), note=' "Taxi to the airport"')
    s.commit()
    print("  + money request: Fatima asks Ahmed for 300 SDG")


def seed_system_only(s) -> None:
    """For real use: no demo people. Only the revenue wallet (the billers come next)."""
    get_or_create_user(s, *PEOPLE[0])
    s.commit()
    print("  = SudaPay Revenue (system wallet)")


def main(demo: bool = True) -> None:
    if not demo:
        with SessionLocal() as s:
            print("System:")
            seed_system_only(s)
            print("Billers:")
            seed_billers(s)
        print("\nDone. No demo accounts. Register a real account, then make it the owner:")
        print("  .venv\\Scripts\\python.exe scripts\\make_owner.py <phone>")
        return
    with SessionLocal() as s:
        print("People:")
        users = seed_people(s)
        print("Billers:")
        seed_billers(s)
        print("Merchant QR codes:")
        seed_merchant_qrs(s, users)
        print("Cash Reload vouchers:")
        seed_vouchers(s, users)
        print("History:")
        seed_history(s, users)
        seed_request(s, users)

    print("\nDone. Log in with any demo phone, password", PASSWORD, "and PIN", PIN)
    print("  Customer: 0911111111 (Ahmed)   Merchant: 0955555555   Agent: 0977777777   Admin: 0900000000")


if __name__ == "__main__":
    import sys

    main(demo="--no-demo" not in sys.argv)
