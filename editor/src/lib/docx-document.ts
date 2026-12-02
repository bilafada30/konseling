import JSZip from "jszip";
import type { DocumentSection } from "./pdf-document";

const declaration = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const wordNs = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const relNs =
  "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const contentWidth = 9986;

function xml(value: string) {
  return String(value)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "")
    .replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&apos;",
        })[c]!,
    );
}

function run(text: string, size = 21, bold = false, color = "171717") {
  return `<w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/>${bold ? "<w:b/>" : ""}<w:color w:val="${color}"/><w:sz w:val="${size}"/><w:szCs w:val="${size}"/></w:rPr>${text
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map(
      (line, i) =>
        `${i ? "<w:br/>" : ""}<w:t xml:space="preserve">${xml(line)}</w:t>`,
    )
    .join("")}</w:r>`;
}

function paragraph(content: string, properties = "") {
  return `<w:p><w:pPr>${properties}${properties.includes("<w:spacing") ? "" : '<w:spacing w:before="0" w:after="0" w:line="260" w:lineRule="exact"/>'}</w:pPr>${content}</w:p>`;
}

function cell(content: string, width: number, margin = 0) {
  return `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/><w:tcMar><w:top w:w="0" w:type="dxa"/><w:left w:w="${margin}" w:type="dxa"/><w:bottom w:w="120" w:type="dxa"/><w:right w:w="0" w:type="dxa"/></w:tcMar><w:vAlign w:val="top"/></w:tcPr>${content}</w:tc>`;
}

function table(rows: string, widths: number[], borders: string) {
  return `<w:tbl><w:tblPr><w:tblW w:w="${contentWidth}" w:type="dxa"/><w:tblInd w:w="0" w:type="dxa"/><w:tblBorders>${borders}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="0" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="0" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${widths.map((width) => `<w:gridCol w:w="${width}"/>`).join("")}</w:tblGrid>${rows}</w:tbl>`;
}

export function buildDocxDocument(
  sections: DocumentSection[],
  logo: Uint8Array,
  printedAt = new Date(),
) {
  const zip = new JSZip();
  const date = printedAt.toLocaleDateString("id-ID", {
    timeZone: "Asia/Makassar",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const image = `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="508000" cy="508000"/><wp:docPr id="1" name="Logo Foodinesia" descr="Logo Foodinesia"/><wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="0" name="foodinesia.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rIdLogo"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="508000" cy="508000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
  const noBorders = ["top", "left", "bottom", "right", "insideH", "insideV"]
    .map((side) => `<w:${side} w:val="nil"/>`)
    .join("");
  const header = table(
    `<w:tr><w:trPr><w:cantSplit/></w:trPr>${cell(
      paragraph(
        run("Formulir Konseling Kerja", 36, true),
        '<w:keepNext/><w:spacing w:after="100" w:line="480" w:lineRule="exact"/>',
      ) + paragraph(run(date, 18, false, "6E6E6E"), "<w:keepNext/>"),
      contentWidth - 800,
    )}${cell(paragraph(image, '<w:keepNext/><w:spacing w:line="800" w:lineRule="atLeast"/><w:jc w:val="right"/>'), 800)}</w:tr>`,
    [contentWidth - 800, 800],
    noBorders,
  );
  const body =
    header +
    sections
      .map((section) => {
        const heading = paragraph(
          run(section.title, 24, true),
          '<w:keepNext/><w:keepLines/><w:pBdr><w:bottom w:val="single" w:sz="8" w:space="4" w:color="171717"/></w:pBdr><w:spacing w:before="200" w:after="120" w:line="320" w:lineRule="exact"/>',
        );
        const rows = section.rows
          .map(
            ([label, value]) =>
              `<w:tr><w:trPr><w:cantSplit/><w:trHeight w:val="460" w:hRule="atLeast"/></w:trPr>${cell(paragraph(run(label, 19, true, "5A5A5A")), 2800)}${cell(paragraph(run(value ?? "", 21)), contentWidth - 2800, 160)}</w:tr>`,
          )
          .join("");
        const lines = `<w:bottom w:val="single" w:sz="4" w:color="D2D2D2"/><w:insideH w:val="single" w:sz="4" w:color="D2D2D2"/>`;
        return (
          heading +
          table(
            rows,
            [2800, contentWidth - 2800],
            noBorders
              .replace('<w:bottom w:val="nil"/>', "")
              .replace('<w:insideH w:val="nil"/>', "") + lines,
          )
        );
      })
      .join("");
  const field = (instruction: string) =>
    `<w:fldSimple w:instr="${instruction}">${run("1", 16, false, "787878")}</w:fldSimple>`;
  zip.file(
    "word/footer1.xml",
    `${declaration}<w:ftr xmlns:w="${wordNs}">${paragraph(run("Dokumen bersifat rahasia | Halaman ", 16, false, "787878") + field("PAGE") + run(" dari ", 16, false, "787878") + field("NUMPAGES"))}</w:ftr>`,
  );
  zip.file("word/media/foodinesia.png", logo);
  zip.file(
    "word/document.xml",
    `${declaration}<w:document xmlns:w="${wordNs}" xmlns:r="${relNs}" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:body>${body}<w:sectPr><w:footerReference w:type="default" r:id="rIdFooter"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="960" w:right="960" w:bottom="960" w:left="960" w:header="0" w:footer="380"/><w:cols w:space="0"/></w:sectPr></w:body></w:document>`,
  );
  zip.file(
    "word/styles.xml",
    `${declaration}<w:styles xmlns:w="${wordNs}"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:sz w:val="21"/><w:lang w:val="id-ID"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:before="0" w:after="0"/></w:pPr></w:pPrDefault></w:docDefaults></w:styles>`,
  );
  zip.file(
    "word/settings.xml",
    `${declaration}<w:settings xmlns:w="${wordNs}"><w:updateFields w:val="true"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`,
  );
  zip.file(
    "word/_rels/document.xml.rels",
    `${declaration}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdLogo" Type="${relNs}/image" Target="media/foodinesia.png"/><Relationship Id="rIdFooter" Type="${relNs}/footer" Target="footer1.xml"/><Relationship Id="rIdStyles" Type="${relNs}/styles" Target="styles.xml"/><Relationship Id="rIdSettings" Type="${relNs}/settings" Target="settings.xml"/></Relationships>`,
  );
  zip.file(
    "_rels/.rels",
    `${declaration}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${relNs}/officeDocument" Target="word/document.xml"/></Relationships>`,
  );
  zip.file(
    "[Content_Types].xml",
    `${declaration}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>${[
      ["document", "document.main"],
      ["footer1", "footer"],
      ["styles", "styles"],
      ["settings", "settings"],
    ]
      .map(
        ([part, type]) =>
          `<Override PartName="/word/${part}.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.${type}+xml"/>`,
      )
      .join("")}</Types>`,
  );
  return zip;
}
