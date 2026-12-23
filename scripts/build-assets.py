from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parent.parent
DOCS = ROOT / "docs"
EDGE = Path(r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe")

SVGS = [
    ("architecture.svg", "architecture.png", 960, 440),
    ("erd.svg", "erd.png", 820, 330),
    ("request-flow.svg", "request-flow.png", 880, 390),
    ("rpo-rto.svg", "rpo-rto.png", 840, 240),
]


def render_svgs_to_png():
    from playwright.sync_api import sync_playwright

    with sync_playwright() as p:
        browser = p.chromium.launch(
            executable_path=str(EDGE) if EDGE.exists() else None,
            headless=True,
        )
        for svg_name, png_name, width, height in SVGS:
            svg_path = DOCS / svg_name
            png_path = DOCS / png_name
            page = browser.new_page(viewport={"width": width, "height": height}, device_scale_factor=2)
            page.goto(svg_path.as_uri(), wait_until="networkidle")
            page.screenshot(path=str(png_path), full_page=True)
            page.close()
            print(f"Rendered {png_path.name} ({png_path.stat().st_size} bytes)")
        browser.close()


def render_report_pdf():
    html_path = DOCS / "BAO-CAO-CLOUD-COMPUTING.html"
    pdf_path = DOCS / "BAO-CAO-CLOUD-COMPUTING.pdf"
    if not html_path.exists():
        print(f"Missing {html_path}", file=sys.stderr)
        sys.exit(1)

    cmd = [
        str(EDGE),
        "--headless",
        "--disable-gpu",
        "--no-pdf-header-footer",
        f"--print-to-pdf={pdf_path}",
        html_path.as_uri(),
    ]
    subprocess.run(cmd, check=True)

    from pypdf import PdfReader

    reader = PdfReader(str(pdf_path))
    print(f"Generated {pdf_path.name}: {len(reader.pages)} pages ({pdf_path.stat().st_size} bytes)")


if __name__ == "__main__":
    render_svgs_to_png()
    if "--pdf" in sys.argv:
        render_report_pdf()
