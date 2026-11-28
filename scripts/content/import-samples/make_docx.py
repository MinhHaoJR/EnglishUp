"""Generate minimal valid .docx sample files using only the Python standard library."""

from pathlib import Path
from xml.sax.saxutils import escape
import zipfile

CONTENT_TYPES_XML = (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
    '<Default Extension="xml" ContentType="application/xml"/>'
    '<Override PartName="/word/document.xml" '
    'ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'
    "</Types>"
)

RELS_XML = (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
    '<Relationship Id="rId1" '
    'Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" '
    'Target="word/document.xml"/>'
    "</Relationships>"
)

W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"


def wrap_document(body_xml: str) -> str:
    return (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        f'<w:document xmlns:w="{W_NS}">'
        f"<w:body>{body_xml}<w:sectPr/></w:body>"
        "</w:document>"
    )


def make_paragraph(text: str) -> str:
    return f'<w:p><w:r><w:t xml:space="preserve">{escape(text)}</w:t></w:r></w:p>'


def make_table(rows: list[list[str]]) -> str:
    cols = len(rows[0]) if rows else 0
    grid = "".join('<w:gridCol w:w="2000"/>' for _ in range(cols))
    tr_xml = []
    for row in rows:
        cells = "".join(f"<w:tc>{make_paragraph(cell)}</w:tc>" for cell in row)
        tr_xml.append(f"<w:tr>{cells}</w:tr>")
    return (
        "<w:tbl>"
        '<w:tblPr><w:tblW w:w="0" w:type="auto"/></w:tblPr>'
        f"<w:tblGrid>{grid}</w:tblGrid>"
        f'{"".join(tr_xml)}'
        "</w:tbl>"
        "<w:p/>"
    )


def write_docx(path: Path, body_xml: str) -> None:
    document_xml = wrap_document(body_xml)
    with zipfile.ZipFile(path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("[Content_Types].xml", CONTENT_TYPES_XML.encode("utf-8"))
        zf.writestr("_rels/.rels", RELS_XML.encode("utf-8"))
        zf.writestr("word/document.xml", document_xml.encode("utf-8"))


VOCAB_LINES = [
    "Literacy: khả năng đọc viết",
    "Tuition = course fee: học phí",
    "Passport: hộ chiếu",
    "Urbanization: quá trình đô thị hóa",
    "Graduation: lễ tốt nghiệp",
    "Inequality: sự bất bình đẳng",
    "Career: sự nghiệp",
    "Watershed: lưu vực sông",
    "Afforestation = tree planting: trồng rừng mới",
    "Welfare: phúc lợi xã hội",
    "Dropout: người bỏ học giữa chừng",
    "Flood: lũ lụt",
    "Urbanization: quá trình đô thị hóa",
    "Cohesion: sự gắn kết cộng đồng",
    "Microplastic: hạt vi nhựa",
]

VOCAB_TABLE = [
    ["word", "meaning", "pos", "level", "topic", "definition", "examples"],
    [
        "commute",
        "đi lại hằng ngày giữa nhà và nơi làm việc",
        "verb",
        "B1",
        "Work",
        "to travel regularly between home and work or school",
        "Many office workers commute by bus every morning. | She commutes forty minutes to the city center.",
    ],
    [
        "layover",
        "thời gian dừng nối chuyến",
        "noun",
        "B2",
        "Travel",
        "a short stop between two parts of a long flight",
        "We had a three-hour layover at the airport. | Look for a flight with a shorter layover.",
    ],
    [
        "semester",
        "học kỳ",
        "noun",
        "A2",
        "Education",
        "one of the two main periods in a school or university year",
        "The spring semester starts in February. | Students take final exams at the end of each semester.",
    ],
    [
        "smog",
        "khói bụi ô nhiễm",
        "noun",
        "B2",
        "Environment",
        "a mixture of smoke and fog that pollutes city air",
        "Thick smog covered the valley after several dry days. | Cleaner public transport can reduce urban smog.",
    ],
    [
        "nutrition",
        "dinh dưỡng",
        "noun",
        "B1",
        "Health",
        "the process of getting the food needed for health and growth",
        "Good nutrition helps children stay active at school. | A balanced meal provides basic daily nutrition.",
    ],
    [
        "telehealth",
        "khám chữa bệnh từ xa",
        "noun",
        "C1",
        "Health",
        "medical care and health advice delivered remotely over the internet or phone",
        "Rural clinics use telehealth to consult city specialists. | Telehealth appointments save travel time for elderly patients.",
    ],
]


def main() -> None:
    out_dir = Path(__file__).resolve().parent
    lines_body = "".join(make_paragraph(line) for line in VOCAB_LINES)
    write_docx(out_dir / "vocab-lines.docx", lines_body)
    write_docx(out_dir / "vocab-table.docx", make_table(VOCAB_TABLE))


if __name__ == "__main__":
    main()
