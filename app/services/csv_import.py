from __future__ import annotations

import csv
import io
from decimal import Decimal, InvalidOperation

from pydantic import ValidationError
from sqlalchemy.orm import Session

from app.models import Transaction
from app.schemas import TransactionInput, amount_to_paise
from app.services.categorization import suggest_category

MAX_BYTES = 1024 * 1024
MAX_ROWS = 5000
REQUIRED_COLUMNS = {"description", "amount", "transaction_date"}
OPTIONAL_COLUMNS = {"transaction_type", "category"}


class CsvImportError(ValueError):
    pass


def import_csv(session: Session, content: bytes) -> dict:
    if len(content) > MAX_BYTES:
        raise CsvImportError("CSV file exceeds the 1 MiB upload limit")
    try:
        text = content.decode("utf-8-sig")
    except UnicodeDecodeError as exc:
        raise CsvImportError("CSV must be UTF-8 encoded") from exc
    reader = csv.reader(io.StringIO(text, newline=""), strict=True)
    try:
        headers = [header.strip() for header in next(reader)]
    except StopIteration as exc:
        raise CsvImportError("CSV is empty or has no header row") from exc
    except csv.Error as exc:
        raise CsvImportError(f"CSV header could not be read: {exc}") from exc
    if not headers or not any(headers):
        raise CsvImportError("CSV is empty or has no header row")
    if len(headers) != len(set(headers)):
        raise CsvImportError("CSV contains duplicate column names")
    missing = sorted(REQUIRED_COLUMNS - set(headers))
    if missing:
        raise CsvImportError("Missing required CSV column(s): " + ", ".join(missing))
    unknown = sorted(set(headers) - REQUIRED_COLUMNS - OPTIONAL_COLUMNS)
    if unknown:
        raise CsvImportError("Unrecognized CSV column(s): " + ", ".join(unknown))

    # Parse before persistence so an oversized file cannot partially import.
    # strict=True rejects characters after a closing quote and unclosed quotes.
    # Physical line numbers identify each record's start, including multiline fields.
    parsed = []
    errors = []
    total_rows = 0
    while True:
        row_number = reader.line_num + 1
        try:
            values = next(reader)
        except StopIteration:
            break
        except csv.Error as exc:
            total_rows += 1
            errors.append({"row": row_number, "error": f"Malformed CSV quoting: {exc}"})
            if total_rows > MAX_ROWS:
                raise CsvImportError("CSV exceeds the 5000 data-row limit")
            continue
        if not values or not any(value.strip() for value in values):
            continue
        total_rows += 1
        if total_rows > MAX_ROWS:
            raise CsvImportError("CSV exceeds the 5000 data-row limit")
        parsed.append((row_number, values))

    objects = []
    for row_number, values in parsed:
        if len(values) > len(headers):
            errors.append({"row": row_number, "error": "Too many values for the declared CSV columns"})
            continue
        row = {name: (values[index].strip() if index < len(values) else "") for index, name in enumerate(headers)}
        missing_cells = [name for name in sorted(REQUIRED_COLUMNS) if not row.get(name)]
        if missing_cells:
            errors.append({"row": row_number, "error": "Missing value(s): " + ", ".join(missing_cells)})
            continue
        try:
            payload = TransactionInput.model_validate({
                "description": row["description"],
                "amount": Decimal(row["amount"]),
                "transaction_date": row["transaction_date"],
                "category": row.get("category", ""),
                "transaction_type": (row.get("transaction_type") or "expense").casefold(),
                "merchant": "",
                "notes": "Imported from CSV",
            })
            objects.append(Transaction(
                description=payload.description,
                amount_paise=amount_to_paise(payload.amount),
                transaction_type=payload.transaction_type,
                category=payload.category or suggest_category(payload.description),
                transaction_date=payload.transaction_date,
                merchant=payload.merchant,
                notes=payload.notes,
                category_source="user" if payload.category else "suggested",
                is_demo=False,
            ))
        except (ValidationError, InvalidOperation, ValueError) as exc:
            if isinstance(exc, ValidationError):
                message = str(exc.errors()[0].get("msg", "Invalid row")).removeprefix("Value error, ")
            else:
                message = str(exc) or "Invalid transaction row"
            errors.append({"row": row_number, "error": message})
    if objects:
        session.add_all(objects)
        session.commit()
    errors.sort(key=lambda item: item["row"])
    return {"imported": len(objects), "errors": errors, "total_rows": total_rows}
