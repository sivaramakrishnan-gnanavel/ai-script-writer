import html
import io
import re
import zipfile
from html.parser import HTMLParser

from fastapi import HTTPException
from fastapi.responses import Response

from backend.services.workspace import workspace


class ReportText(HTMLParser):
    """Collect block paragraphs and explicit editor line breaks."""

    block_tags = frozenset({"div", "p", "h1", "h2", "h3", "li", "tr", "blockquote"})

    def __init__(self):
        super().__init__()
        self.lines = []
        self.parts = []

    def handle_data(self, data):
        self.parts.append(data)

    def flush_line(self):
        self.lines.append("".join(self.parts))
        self.parts.clear()

    def handle_starttag(self, tag, attrs):
        if tag == "br" or (tag in self.block_tags and self.parts):
            self.flush_line()

    def handle_endtag(self, tag):
        if tag in self.block_tags and self.parts:
            self.flush_line()


def report_lines(report):
    if report.get("html"):
        parser = ReportText()
        parser.feed(report["html"])
        parser.close()
        if parser.parts:
            parser.flush_line()
        return parser.lines
    return [block.get("text", "") for block in report.get("draft", [])]


# XML 1.0 excludes control characters, surrogate code points and FFFE/FFFF.
_invalid_xml = re.compile(
    r"[^\x09\x0A\x0D\x20-\uD7FF\uE000-\uFFFD\U00010000-\U0010FFFF]"
)


def export(project_id: str, index: int):
    movies = workspace()["movies"] or []
    movie = next((m for m in movies if m["id"] == project_id), None)
    if not movie or index < 0 or index >= len(movie.get("reports", [])):
        raise HTTPException(404, "Report not found")
    report = movie["reports"][index]
    if report.get("pending"):
        raise HTTPException(409, "Report has not been generated")
    paragraphs = "".join(
        '<w:p><w:r><w:t xml:space="preserve">'
        + html.escape(_invalid_xml.sub("", line))
        + "</w:t></w:r></w:p>"
        for paragraph in report_lines(report)
        for line in paragraph.replace("\r\n", "\n").replace("\r", "\n").split("\n")
    )
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as archive:
        archive.writestr(
            "[Content_Types].xml",
            '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
        )
        archive.writestr(
            "_rels/.rels",
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
        )
        archive.writestr(
            "word/document.xml",
            '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'
            + paragraphs
            + "</w:body></w:document>",
        )
    return Response(
        buffer.getvalue(),
        media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        headers={"Content-Disposition": 'attachment; filename="report.docx"'},
    )
