"""Where the Diagram view draws each block (graphical builder chunk 6, 7 December 2026).

Advisory view data, never configuration: sheet "19. Diagram Layout" holds one row per block (Block ID, X, Y), the
Program block as "(program)". A line segment moved by hand (owner, 8 December 2026: Visio-style connectors) is a row
"route:<child>><parent>#<segments>.<segment>" holding X for a vertical segment or Y for a horizontal one (the other 0).
The engine and the checks never read it; the Diagram view uses it to put blocks back
where the user left them, and a missing, stale or damaged row just falls back to the automatic layout.
(The plan named it "17. Layout"; 17 and 18 were already taken by Document PNs and Program Milestones.)
"""
import re
from openpyxl.styles import Font, PatternFill, Alignment

SHEET = '19. Diagram Layout'
LIMIT = 100000


def save_layout(wb, layout):
    """Replace the sheet's rows with `layout` ({block id: {x, y}}). An empty layout clears the rows.
    A damaged entry (bad id, not a number, off the canvas) is dropped, never a reason to refuse the save:
    that block simply goes back to the automatic layout."""
    if not isinstance(layout, dict):
        raise ValueError('Diagram layout must be an object')
    rows = []
    for key, at in layout.items():
        key = str(key).strip()
        if not key or len(key) > 120 or not re.fullmatch(r'[^\x00-\x1f]+', key) or not isinstance(at, dict):
            continue
        try:
            x, y = round(float(at.get('x'))), round(float(at.get('y')))
        except (TypeError, ValueError, OverflowError):
            continue
        if not (0 <= x <= LIMIT and 0 <= y <= LIMIT):
            continue
        rows.append((key, x, y))
        if len(rows) >= 1000:
            break
    ws = wb[SHEET] if SHEET in wb.sheetnames else wb.create_sheet(SHEET)
    for row in ws:
        for c in row:
            c.value = None
    ws['A1'] = 'Diagram Layout'
    ws['A1'].font = Font(bold=True, size=12, color='1F3A5F')
    ws['A2'] = ('Where the Diagram view (Config Data) draws each block, and any line segment moved by hand (rows starting '
                '"route:"). View data only: no document or check reads it. Delete a row, or the sheet, and that block or '
                'line goes back to the automatic layout.')
    for c, h in enumerate(['Block ID', 'X', 'Y'], 1):
        cell = ws.cell(4, c, h)
        cell.fill = PatternFill('solid', fgColor='1F3A5F')
        cell.font = Font(bold=True, color='FFFFFF')
    for r, (key, x, y) in enumerate(rows, 5):
        ws.cell(r, 1, key).alignment = Alignment(vertical='top')
        ws.cell(r, 2, x)
        ws.cell(r, 3, y)
    ws.column_dimensions['A'].width = 40
    ws.column_dimensions['B'].width = 10
    ws.column_dimensions['C'].width = 10
    ws.freeze_panes = 'A5'
    ws.sheet_view.showGridLines = False
    return len(rows)
