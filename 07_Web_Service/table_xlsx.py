#!/usr/bin/env python3
"""Write a table to an Excel workbook (owner, 7 December 2026: export the Program Documents table to Excel).

Usage: table_xlsx.py OUT.xlsx < {"sheet": "...", "title": "...", "columns": [...], "widths": [...], "rows": [[...], ...]}
One sheet: a title line, the header row (frozen, with filters) and one row per table row, all as text.
"""
import json, sys
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter

THIN = Side(style="thin", color="BFC7D0")
BORDER = Border(left=THIN, right=THIN, top=THIN, bottom=THIN)


def clean(value):
    text = "" if value is None else str(value)
    # Excel rejects control characters and would run a leading = + - @ as a formula.
    text = "".join(ch for ch in text if ch in "\t\n" or ord(ch) >= 32)
    return "'" + text if text[:1] in ("=", "+", "-", "@") and len(text) > 1 and not text[1:2].isdigit() else text


def main():
    out = sys.argv[1]
    spec = json.load(sys.stdin)
    columns = [str(c) for c in spec.get("columns", [])]
    rows = spec.get("rows", [])
    widths = spec.get("widths") or []
    wb = Workbook(); ws = wb.active
    ws.title = (str(spec.get("sheet") or "Table"))[:31]
    ws.cell(1, 1, clean(spec.get("title") or "")).font = Font(name="Arial", size=12, bold=True, color="1F3A5F")
    for i, name in enumerate(columns, 1):
        c = ws.cell(3, i, name)
        c.font = Font(name="Arial", bold=True, color="FFFFFF"); c.fill = PatternFill("solid", fgColor="1F3A5F")
        c.border = BORDER; c.alignment = Alignment(vertical="center", wrap_text=True)
        ws.column_dimensions[get_column_letter(i)].width = widths[i - 1] if i - 1 < len(widths) else 18
    for r, row in enumerate(rows, 4):
        for i in range(len(columns)):
            c = ws.cell(r, i + 1, clean(row[i] if i < len(row) else ""))
            c.font = Font(name="Arial", size=10); c.border = BORDER; c.alignment = Alignment(vertical="top", wrap_text=True)
    ws.freeze_panes = "B4"
    if columns:
        ws.auto_filter.ref = f"A3:{get_column_letter(len(columns))}{max(3, len(rows) + 3)}"
    wb.save(out)


if __name__ == "__main__":
    main()
