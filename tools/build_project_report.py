#!/usr/bin/env python3
"""Render the current Markdown report with the installed Manus PDF converter.

Run from the repository root: python tools/build_project_report.py
Financial/account data is never accessed. Screenshot references are local,
synthetic artifacts already included in the report's source directory.
"""
from pathlib import Path
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "docs" / "project-report.md"
OUTPUT = ROOT / "docs" / "Project_Report.pdf"
PRINT_STYLE = """<style>
@page { size: A4; margin: 17mm 16mm; }
body { font-size: 10.2pt !important; line-height: 1.48 !important; color: #232925; }
h1 { font-size: 22pt !important; line-height: 1.18 !important; }
h2 { font-size: 15pt !important; margin-top: 1.2em !important; }
h3 { font-size: 11.5pt !important; }
h1, h2, h3 { break-after: avoid !important; page-break-after: avoid !important; }
table, .table-container { break-inside: auto !important; page-break-inside: auto !important; }
tr { break-inside: avoid !important; page-break-inside: avoid !important; }
thead { display: table-header-group; }
th, td { font-size: 9.2pt !important; padding: 6px 8px !important; }
pre { font-size: 8.5pt !important; line-height: 1.35 !important; }
img { display: block; max-width: 100% !important; max-height: 202mm !important; width: auto !important; height: auto !important; object-fit: contain; margin-inline: auto; }
</style>

"""


def main() -> None:
    source = SOURCE.read_text(encoding="utf-8")
    source = source.replace("](" + "screenshots/", "](" + (SOURCE.parent / "screenshots").as_posix() + "/")
    with tempfile.TemporaryDirectory(prefix="spendwise-report-") as temp:
        prepared = Path(temp) / "Spendwise_CIA3_Report.md"
        prepared.write_text(PRINT_STYLE + source, encoding="utf-8")
        subprocess.run(["manus-md-to-pdf", str(prepared), str(OUTPUT)], check=True)
    if not OUTPUT.is_file() or OUTPUT.stat().st_size == 0:
        raise RuntimeError("The report converter did not write a complete PDF.")
    print(f"Current report PDF: {OUTPUT}")


if __name__ == "__main__":
    main()
