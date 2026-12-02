import hashlib
import json
import re
import sys
from pathlib import Path

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / "artifacts" / "pdf-tools"))
import pymupdf

directory = root / "artifacts" / "pdf"
report = []
for reference in sorted(directory.glob("reference-*.pdf")):
    actual = directory / reference.name.replace("reference-", "current-", 1)
    with pymupdf.open(reference) as expected, pymupdf.open(actual) as current:
        assert len(expected) == len(current), reference.name
        pages = []
        for index, (a, b) in enumerate(zip(expected, current), 1):
            first = a.get_pixmap(matrix=pymupdf.Matrix(1.5, 1.5), alpha=False)
            second = b.get_pixmap(matrix=pymupdf.Matrix(1.5, 1.5), alpha=False)
            equal = first.samples == second.samples
            first.save(directory / f"{reference.stem}-page-{index}.png")
            second.save(directory / f"{actual.stem}-page-{index}.png")
            pages.append({"page": index, "identical_pixels": equal, "sha256": hashlib.sha256(second.samples).hexdigest()})
            assert equal, f"Visual difference in {actual.name}, page {index}"
        report.append({"case": actual.stem, "pages": pages})

for pdf in sorted(directory.glob("current-*.pdf")):
    with pymupdf.open(pdf) as doc:
        for index, page in enumerate(doc, 1):
            assert abs(page.rect.width - 595.28) < 0.05 and abs(page.rect.height - 841.89) < 0.05
            text = page.get_text()
            assert f"Dokumen bersifat rahasia | Halaman {index} dari {len(doc)}" in text, pdf.name
            if index == 1:
                assert page.get_images(), "Logo missing on first page"
            for block in page.get_text("dict")["blocks"]:
                for line in block.get("lines", []):
                    for span in line["spans"]:
                        if span["text"].startswith("Dokumen bersifat rahasia"):
                            continue
                        x0, y0, x1, y1 = span["bbox"]
                        # Standard Helvetica glyph extents vary slightly from jsPDF's rounded width table.
                        assert x0 >= 47 and x1 <= 549.28 and y0 >= 35 and y1 <= 784.5, (pdf.name, index, span["text"], span["bbox"])
        if pdf.stem == "current-tall-row":
            text = "\n".join(page.get_text() for page in doc)
            assert "AWAL" in text and "AKHIR" in text
            assert len(re.findall(r"(?m)^x$", text)) == 470, "Lines lost during pagination"
            for index, page in enumerate(doc, 1):
                page.get_pixmap(matrix=pymupdf.Matrix(1.5, 1.5), alpha=False).save(directory / f"current-tall-row-page-{index}.png")

browser_pdf = directory / "browser-download.pdf"
if browser_pdf.exists():
    with pymupdf.open(browser_pdf) as doc:
        assert doc[0].get_images(), "Browser download missing logo"
        for index, page in enumerate(doc, 1):
            assert f"Dokumen bersifat rahasia | Halaman {index} dari {len(doc)}" in page.get_text()
        doc[0].get_pixmap(matrix=pymupdf.Matrix(1.5, 1.5), alpha=False).save(directory / "browser-download-page-1.png")

(directory / "visual-comparison.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
print(json.dumps({"reference_cases": len(report), "compared_pages": sum(len(case["pages"]) for case in report), "identical_pixels": True, "bounds_and_tall_row": "PASS"}))
