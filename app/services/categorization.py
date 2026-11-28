from __future__ import annotations

RULES: tuple[tuple[str, tuple[str, ...]], ...] = (
    ("Food", ("grocery", "grocer", "vegetable", "produce", "restaurant", "lunch", "dinner", "breakfast", "cafe", "coffee", "food", "swiggy", "zomato", "bakery", "milk")),
    ("Transport", ("metro", "bus", "train", "taxi", "uber", "ola", "fuel", "petrol", "diesel", "parking", "transport", "flight", "auto")),
    ("Shopping", ("shop", "purchase", "amazon", "flipkart", "clothing", "clothes", "supplies", "mall", "retail")),
    ("Education", ("course", "tuition", "school", "college", "book", "books", "education", "exam", "class")),
    ("Housing", ("rent", "mortgage", "housing", "maintenance", "repair", "furniture")),
    ("Utilities", ("electricity", "power bill", "water bill", "internet", "wifi", "utility", "gas bill", "phone bill", "mobile recharge")),
    ("Health", ("pharmacy", "medicine", "doctor", "hospital", "clinic", "health", "medical", "dental")),
    ("Entertainment", ("movie", "cinema", "concert", "game", "streaming", "netflix", "spotify", "entertainment", "ticket")),
    ("Salary", ("salary", "payroll", "paycheck", "wage", "income")),
)


def suggest_category(description: str) -> str:
    text = " ".join(description.casefold().split())
    for category, keywords in RULES:
        if any(keyword in text for keyword in keywords):
            return category
    return "Other"
