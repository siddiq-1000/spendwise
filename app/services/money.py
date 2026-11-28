from decimal import Decimal


def rupees(paise: int) -> float:
    """Serialize stored integer paise as a JSON numeric rupee amount."""
    return float(Decimal(paise) / Decimal(100))


def money_text(paise: int) -> str:
    return f"₹{Decimal(paise) / Decimal(100):,.2f}"
