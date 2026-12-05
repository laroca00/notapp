import { utf8, zip } from './zip';

export type DocxPage = {
  title: string;
  /** PNG bytes of the rendered page, with its pixel size. */
  image?: { data: Uint8Array; width: number; height: number };
  /** Typed text and recognized handwriting, one paragraph per entry. */
  paragraphs: string[];
};

const EMU_PER_INCH = 914400;
const MAX_W = 6 * EMU_PER_INCH;
const MAX_H = 8.6 * EMU_PER_INCH;

export function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    // Control characters are not allowed in XML.
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
}

function paragraph(text: string, opts: { heading?: boolean } = {}): string {
  const runs = text
    .split('\n')
    .map((line, i) => `${i ? '<w:br/>' : ''}<w:t xml:space="preserve">${escapeXml(line)}</w:t>`)
    .join('');
  const rpr = opts.heading ? '<w:rPr><w:b/><w:sz w:val="32"/></w:rPr>' : '';
  return `<w:p><w:r>${rpr}${runs}</w:r></w:p>`;
}

function picture(rel: string, id: number, cx: number, cy: number): string {
  return `<w:p><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${id}" name="Sayfa ${id}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${id}" name="page${id}.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rel}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
}

/** Builds a Word document: per page a heading, the page picture and its text. */
export function buildDocx(title: string, pages: DocxPage[]): Uint8Array {
  const media: { name: string; data: Uint8Array }[] = [];
  const rels: string[] = [];
  const body: string[] = [paragraph(title, { heading: true })];

  pages.forEach((page, i) => {
    if (i > 0) body.push('<w:p><w:r><w:br w:type="page"/></w:r></w:p>');
    body.push(paragraph(page.title, { heading: true }));
    if (page.image) {
      const id = i + 1;
      const rel = `rIdImg${id}`;
      const name = `page${id}.png`;
      media.push({ name, data: page.image.data });
      rels.push(
        `<Relationship Id="${rel}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${name}"/>`,
      );
      let cx = MAX_W;
      let cy = Math.round((MAX_W * page.image.height) / page.image.width);
      if (cy > MAX_H) {
        cx = Math.round((cx * MAX_H) / cy);
        cy = MAX_H;
      }
      body.push(picture(rel, id, cx, cy));
    }
    for (const p of page.paragraphs) if (p.trim()) body.push(paragraph(p));
  });

  const document = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><w:body>${body.join('')}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`;

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`;

  const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`;

  const docRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels.join('')}</Relationships>`;

  return zip([
    { name: '[Content_Types].xml', data: utf8(contentTypes) },
    { name: '_rels/.rels', data: utf8(rootRels) },
    { name: 'word/document.xml', data: utf8(document) },
    { name: 'word/_rels/document.xml.rels', data: utf8(docRels) },
    ...media.map((m) => ({ name: `word/media/${m.name}`, data: m.data })),
  ]);
}

function decodeXml(text: string): string {
  return text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, '&');
}

/** Paragraph texts from word/document.xml. */
export function docxParagraphs(xml: string): string[] {
  const out: string[] = [];
  const paragraphs = xml.match(/<w:p[\s>][\s\S]*?<\/w:p>/g) ?? [];
  for (const p of paragraphs) {
    let text = '';
    const tokens = p.match(/<w:t(?:\s[^>]*)?>[\s\S]*?<\/w:t>|<w:tab\/>|<w:br[^>]*\/>/g) ?? [];
    for (const t of tokens) {
      if (t.startsWith('<w:tab')) text += '\t';
      else if (t.startsWith('<w:br')) text += '\n';
      else text += decodeXml(t.replace(/^<w:t[^>]*>/, '').replace(/<\/w:t>$/, ''));
    }
    out.push(text);
  }
  return out;
}

/**
 * Splits paragraphs into page-sized chunks for lined paper (about `charsPerLine`
 * characters per line, `linesPerPage` lines per page).
 */
export function paginate(paragraphs: string[], charsPerLine = 60, linesPerPage = 28): string[][] {
  const pages: string[][] = [];
  let current: string[] = [];
  let lines = 0;
  for (const p of paragraphs) {
    const need = Math.max(1, Math.ceil(p.length / charsPerLine));
    if (lines + need > linesPerPage && current.length) {
      pages.push(current);
      current = [];
      lines = 0;
    }
    current.push(p);
    lines += need;
  }
  if (current.length) pages.push(current);
  return pages;
}
