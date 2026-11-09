"""Make one account the SudaPay owner (role 'admin').

Run (from the backend folder) after the owner has registered in the app:
    .venv\\Scripts\\python.exe scripts\\make_owner.py 0912345678
    .venv\\Scripts\\python.exe scripts\\make_owner.py +60123456789

The owner keeps a normal wallet and also sees the owner dashboard.
This is a command on the server on purpose: nobody can become the owner
from the website.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from sqlalchemy import select  # noqa: E402

from app.database import SessionLocal  # noqa: E402
from app.models import User  # noqa: E402
from app.utils.phone import local_format, normalize_phone  # noqa: E402


def main(args: list[str]) -> int:
    if len(args) != 1:
        print(__doc__)
        return 1
    phone = normalize_phone(args[0])
    if phone is None:
        print("Not a valid mobile number:", args[0])
        return 1
    with SessionLocal() as s:
        user = s.scalar(select(User).where(User.phone_number == phone))
        if user is None:
            print("No account uses", phone, "- register in the app first.")
            return 1
        if user.role in ("system", "biller"):
            print("This is a system account.")
            return 1
        user.role = "admin"
        user.is_merchant = False
        s.commit()
        print(f"{user.full_name} ({local_format(phone)}) is now the owner.")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
