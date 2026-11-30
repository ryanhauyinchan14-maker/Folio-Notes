import JSZip from 'jszip';
import type {
  Page,
  SlideBackground,
  SlideChartElement,
  SlideElement,
  SlideGraphicElement,
  SlideImageElement,
  SlideShapeElement,
  SlideTableElement,
  SlideTextElement,
} from '../types/notes';
import { sanitizeExportFilename, triggerBlobDownload } from '../utils/exportNotebook';

const EMU_PER_PX = 9525;

function pxToEmu(px: number): number {
  return Math.max(0, Math.round(px * EMU_PER_PX));
}

function escapeXml(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function normalizeHexColor(hex: string | undefined, fallback = '072D59'): string {
  if (!hex || hex === 'transparent') return fallback;
  const cleaned = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) return cleaned.toUpperCase();
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    return cleaned
      .split('')
      .map((c) => c + c)
      .join('')
      .toUpperCase();
  }
  return fallback;
}

function resolveBackgroundHex(bg: SlideBackground): string {
  if (bg.kind === 'solid' && bg.color) return normalizeHexColor(bg.color, 'FFFFFF');
  if (bg.kind === 'gradient' && bg.gradient) {
    const match = bg.gradient.match(/#[0-9a-fA-F]{3,6}/);
    if (match) return normalizeHexColor(match[0], 'FFFFFF');
  }
  return 'FFFFFF';
}

function decodeBase64DataUrl(
  dataUrl: string,
): { bytes: Uint8Array; ext: 'png' | 'jpg'; mime: string } | null {
  const match = /^data:(image\/(png|jpeg|jpg|webp|svg\+xml));base64,(.+)$/i.exec(dataUrl);
  if (!match) return null;
  const rawExt = match[2].toLowerCase();
  const ext: 'png' | 'jpg' = rawExt === 'jpeg' || rawExt === 'jpg' ? 'jpg' : 'png';
  const binary =
    typeof atob === 'function'
      ? atob(match[3])
      : Buffer.from(match[3], 'base64').toString('binary');
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return {
    bytes,
    ext,
    mime: ext === 'jpg' ? 'image/jpeg' : 'image/png',
  };
}

function mapShapeToPreset(shape: SlideShapeElement['shape']): string {
  switch (shape) {
    case 'circle':
      return 'ellipse';
    case 'triangle':
      return 'triangle';
    case 'arrow':
      return 'rightArrow';
    case 'star':
      return 'star5';
    case 'rounded-rect':
    case 'pill':
      return 'roundRect';
    case 'speech-bubble':
      return 'wedgeRoundRectCallout';
    case 'line':
    case 'divider':
      return 'line';
    default:
      return 'rect';
  }
}

function renderTextBoxXml(el: SlideTextElement, shapeId: number): string {
  const x = pxToEmu(el.x);
  const y = pxToEmu(el.y);
  const cx = Math.max(pxToEmu(20), pxToEmu(el.width));
  const cy = Math.max(pxToEmu(16), pxToEmu(el.height));
  const sz = Math.max(800, Math.round(el.fontSize * 75));
  const color = normalizeHexColor(el.color, '072D59');
  const algn = el.align === 'center' ? 'ctr' : el.align === 'right' ? 'r' : 'l';
  const lines = (el.text || '').split(/\r?\n/);

  const bgXml =
    el.backgroundColor && el.backgroundColor !== 'transparent'
      ? `<a:solidFill><a:srgbClr val="${normalizeHexColor(el.backgroundColor, 'FFFFFF')}"/></a:solidFill>`
      : '<a:noFill/>';

  const paragraphsXml = lines
    .map(
      (line) =>
        `<a:p><a:pPr algn="${algn}"/><a:r><a:rPr lang="en-US" sz="${sz}" b="${
          el.bold ? '1' : '0'
        }" i="${el.italic ? '1' : '0'}"><a:solidFill><a:srgbClr val="${color}"/></a:solidFill><a:latin typeface="${escapeXml(
          el.fontFamily.split(',')[0] || 'Plus Jakarta Sans',
        )}"/></a:rPr><a:t>${escapeXml(line)}</a:t></a:r></a:p>`,
    )
    .join('');

  return `<p:sp>
    <p:nvSpPr>
      <p:cNvPr id="${shapeId}" name="TextBox ${shapeId}"/>
      <p:cNvSpPr txBox="1"/>
      <p:nvPr/>
    </p:nvSpPr>
    <p:spPr>
      <a:xfrm rot="${Math.round((el.rotation || 0) * 60000)}"><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm>
      <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
      ${bgXml}
      <a:ln><a:noFill/></a:ln>
    </p:spPr>
    <p:txBody>
      <a:bodyPr wrap="square" lIns="72000" rIns="72000" tIns="48000" bIns="48000"/>
      <a:lstStyle/>
      ${paragraphsXml}
    </p:txBody>
  </p:sp>`;
}

function renderShapeXml(el: SlideShapeElement, shapeId: number): string {
  const x = pxToEmu(el.x);
  const y = pxToEmu(el.y);
  const cx = Math.max(pxToEmu(10), pxToEmu(el.width));
  const cy = Math.max(pxToEmu(4), pxToEmu(el.height));
  const prst = mapShapeToPreset(el.shape);
  const fill =
    el.fillColor && el.fillColor !== 'transparent'
      ? `<a:solidFill><a:srgbClr val="${normalizeHexColor(el.fillColor, 'DBF2FC')}"/></a:solidFill>`
      : '<a:noFill/>';
  const ln =
    el.strokeWidth > 0 && el.strokeColor && el.strokeColor !== 'transparent'
      ? `<a:ln w="${Math.max(12700, Math.round(el.strokeWidth * 9525))}"><a:solidFill><a:srgbClr val="${normalizeHexColor(
          el.strokeColor,
          '072D59',
        )}"/></a:solidFill></a:ln>`
      : '<a:ln><a:noFill/></a:ln>';

  return `<p:sp>
    <p:nvSpPr>
      <p:cNvPr id="${shapeId}" name="Shape ${shapeId}"/>
      <p:cNvSpPr/>
      <p:nvPr/>
    </p:nvSpPr>
    <p:spPr>
      <a:xfrm rot="${Math.round((el.rotation || 0) * 60000)}"><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm>
      <a:prstGeom prst="${prst}"><a:avLst/></a:prstGeom>
      ${fill}
      ${ln}
    </p:spPr>
  </p:sp>`;
}

function renderTableXml(el: SlideTableElement, shapeId: number): string {
  const x = pxToEmu(el.x);
  const y = pxToEmu(el.y);
  const cx = Math.max(pxToEmu(60), pxToEmu(el.width));
  const cy = Math.max(pxToEmu(40), pxToEmu(el.height));
  const rows = el.rows.length > 0 ? el.rows : [['Header 1', 'Header 2'], ['Value 1', 'Value 2']];
  const cols = Math.max(1, rows[0]?.length ?? 1);
  const colW = Math.round(cx / cols);
  const rowH = Math.round(cy / rows.length);
  const sz = Math.max(800, Math.round((el.fontSize || 18) * 75));
  const borderHex = normalizeHexColor(el.borderColor, 'CBD5E1');
  const headerBg = normalizeHexColor(el.headerBgColor, '072D59');
  const headerTxt = normalizeHexColor(el.headerTextColor, 'FFFFFF');
  const cellBg = normalizeHexColor(el.cellBgColor, 'FFFFFF');
  const cellTxt = normalizeHexColor(el.cellTextColor, '072D59');

  const gridCols = Array.from({ length: cols }, () => `<a:gridCol w="${colW}"/>`).join('');
  const trs = rows
    .map((row, rIdx) => {
      const isHeader = el.headerRow && rIdx === 0;
      const fillHex = isHeader ? headerBg : cellBg;
      const txtHex = isHeader ? headerTxt : cellTxt;
      const tcs = Array.from({ length: cols }, (_, cIdx) => {
        const text = row[cIdx] ?? '';
        return `<a:tc>
          <a:txBody>
            <a:bodyPr/>
            <a:lstStyle/>
            <a:p><a:r><a:rPr lang="en-US" sz="${sz}" b="${
              isHeader ? '1' : '0'
            }"><a:solidFill><a:srgbClr val="${txtHex}"/></a:solidFill></a:rPr><a:t>${escapeXml(
              text,
            )}</a:t></a:r></a:p>
          </a:txBody>
          <a:tcPr>
            <a:lnL w="12700"><a:solidFill><a:srgbClr val="${borderHex}"/></a:solidFill></a:lnL>
            <a:lnR w="12700"><a:solidFill><a:srgbClr val="${borderHex}"/></a:solidFill></a:lnR>
            <a:lnT w="12700"><a:solidFill><a:srgbClr val="${borderHex}"/></a:solidFill></a:lnT>
            <a:lnB w="12700"><a:solidFill><a:srgbClr val="${borderHex}"/></a:solidFill></a:lnB>
            <a:solidFill><a:srgbClr val="${fillHex}"/></a:solidFill>
          </a:tcPr>
        </a:tc>`;
      }).join('');
      return `<a:tr h="${rowH}">${tcs}</a:tr>`;
    })
    .join('');

  return `<p:graphicFrame>
    <p:nvGraphicFramePr>
      <p:cNvPr id="${shapeId}" name="Table ${shapeId}"/>
      <p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr>
      <p:nvPr/>
    </p:nvGraphicFramePr>
    <p:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></p:xfrm>
    <a:graphic>
      <a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table">
        <a:tbl>
          <a:tblPr firstRow="${el.headerRow ? '1' : '0'}" bandRow="1"/>
          <a:tblGrid>${gridCols}</a:tblGrid>
          ${trs}
        </a:tbl>
      </a:graphicData>
    </a:graphic>
  </p:graphicFrame>`;
}

function renderChartAsDataTableXml(el: SlideChartElement, shapeId: number): string {
  const tableAdapter: SlideTableElement = {
    ...el,
    kind: 'table',
    rows: [
      [el.title || 'Chart Data', `${el.chartKind.toUpperCase()} Value`],
      ...(el.data ?? []).map((d) => [d.label, String(d.value)]),
    ],
    headerRow: true,
    headerBgColor: '#072D59',
    headerTextColor: '#FFFFFF',
    cellBgColor: '#F8FBFE',
    cellTextColor: '#072D59',
    borderColor: '#CBD5E1',
    fontSize: 18,
  };
  return renderTableXml(tableAdapter, shapeId);
}

function renderGraphicFallbackXml(el: SlideGraphicElement, shapeId: number): string {
  const x = pxToEmu(el.x);
  const y = pxToEmu(el.y);
  const cx = Math.max(pxToEmu(10), pxToEmu(el.width));
  const cy = Math.max(pxToEmu(4), pxToEmu(el.height));
  const prst = el.presetId.startsWith('line-')
    ? 'line'
    : el.presetId.includes('circle') || el.presetId.includes('ring')
      ? 'ellipse'
      : el.presetId.includes('diamond')
        ? 'diamond'
        : el.presetId.includes('heart')
          ? 'heart'
          : el.presetId.includes('cloud')
            ? 'cloud'
            : 'roundRect';
  const fill =
    el.fillColor && el.fillColor !== 'transparent'
      ? `<a:solidFill><a:srgbClr val="${normalizeHexColor(el.fillColor, 'DBF2FC')}"/></a:solidFill>`
      : '<a:noFill/>';
  const ln =
    el.strokeWidth > 0 && el.strokeColor && el.strokeColor !== 'transparent'
      ? `<a:ln w="${Math.max(12700, Math.round(el.strokeWidth * 9525))}"><a:solidFill><a:srgbClr val="${normalizeHexColor(
          el.strokeColor,
          '072D59',
        )}"/></a:solidFill></a:ln>`
      : '<a:ln><a:noFill/></a:ln>';

  return `<p:sp>
    <p:nvSpPr>
      <p:cNvPr id="${shapeId}" name="${escapeXml(el.label || `Graphic ${shapeId}`)}"/>
      <p:cNvSpPr/>
      <p:nvPr/>
    </p:nvSpPr>
    <p:spPr>
      <a:xfrm rot="${Math.round((el.rotation || 0) * 60000)}"><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm>
      <a:prstGeom prst="${prst}"><a:avLst/></a:prstGeom>
      ${fill}
      ${ln}
    </p:spPr>
  </p:sp>`;
}

function renderPictureXml(el: SlideImageElement, shapeId: number, relId: string): string {
  const x = pxToEmu(el.x);
  const y = pxToEmu(el.y);
  const cx = Math.max(pxToEmu(20), pxToEmu(el.width));
  const cy = Math.max(pxToEmu(20), pxToEmu(el.height));

  return `<p:pic>
    <p:nvPicPr>
      <p:cNvPr id="${shapeId}" name="Picture ${shapeId}"/>
      <p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr>
      <p:nvPr/>
    </p:nvPicPr>
    <p:blipFill>
      <a:blip r:embed="${relId}"/>
      <a:stretch><a:fillRect/></a:stretch>
    </p:blipFill>
    <p:spPr>
      <a:xfrm rot="${Math.round((el.rotation || 0) * 60000)}"><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm>
      <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
    </p:spPr>
  </p:pic>`;
}

/**
 * Packages Folio Slides pages into a native OpenXML PowerPoint (.pptx) ZIP archive.
 */
export async function buildPptxBlob(_title: string, pages: Page[]): Promise<Blob> {
  const zip = new JSZip();
  const safePages = pages.length > 0 ? pages : [];
  const slideW = pxToEmu(safePages[0]?.paper.width ?? 1920);
  const slideH = pxToEmu(safePages[0]?.paper.height ?? 1080);

  const contentTypesOverrides: string[] = [
    '<Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>',
    '<Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>',
    '<Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>',
    '<Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>',
  ];

  const presentationRels: string[] = [
    '<Relationship Id="rIdMaster1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>',
    '<Relationship Id="rIdTheme1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="theme/theme1.xml"/>',
  ];
  const sldIdLst: string[] = [];

  let mediaCounter = 1;

  for (let i = 0; i < safePages.length; i += 1) {
    const slideNum = i + 1;
    const page = safePages[i];
    const slideData = page.slideData;
    const bgHex = slideData ? resolveBackgroundHex(slideData.background) : 'FFFFFF';

    contentTypesOverrides.push(
      `<Override PartName="/ppt/slides/slide${slideNum}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`,
    );
    presentationRels.push(
      `<Relationship Id="rIdSlide${slideNum}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${slideNum}.xml"/>`,
    );
    sldIdLst.push(`<p:sldId id="${256 + i}" r:id="rIdSlide${slideNum}"/>`);

    const slideRels: string[] = [
      '<Relationship Id="rIdLayout1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>',
    ];

    const elementsXml: string[] = [];
    let shapeId = 2;
    const sorted = [...(slideData?.elements ?? [])].sort((a, b) => a.zIndex - b.zIndex);

    for (const el of sorted as SlideElement[]) {
      if (el.kind === 'text') {
        elementsXml.push(renderTextBoxXml(el, shapeId++));
      } else if (el.kind === 'shape') {
        elementsXml.push(renderShapeXml(el, shapeId++));
      } else if (el.kind === 'table') {
        elementsXml.push(renderTableXml(el, shapeId++));
      } else if (el.kind === 'chart') {
        elementsXml.push(renderChartAsDataTableXml(el, shapeId++));
      } else if (el.kind === 'graphic') {
        elementsXml.push(renderGraphicFallbackXml(el, shapeId++));
      } else if (el.kind === 'image') {
        const decoded = decodeBase64DataUrl(el.dataUrl);
        if (decoded) {
          const mediaName = `image${mediaCounter++}.${decoded.ext}`;
          const rId = `rIdImg${mediaCounter}`;
          zip.file(`ppt/media/${mediaName}`, decoded.bytes);
          slideRels.push(
            `<Relationship Id="${rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/${mediaName}"/>`,
          );
          elementsXml.push(renderPictureXml(el, shapeId++, rId));
        }
      }
    }

    const notesText = slideData?.speakerNotes?.trim() ?? '';
    if (notesText) {
      contentTypesOverrides.push(
        `<Override PartName="/ppt/notesSlides/notesSlide${slideNum}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.notesSlide+xml"/>`,
      );
      slideRels.push(
        `<Relationship Id="rIdNotes${slideNum}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesSlide" Target="../notesSlides/notesSlide${slideNum}.xml"/>`,
      );
      zip.file(
        `ppt/notesSlides/_rels/notesSlide${slideNum}.xml.rels`,
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="../slides/slide${slideNum}.xml"/>
</Relationships>`,
      );
      zip.file(
        `ppt/notesSlides/notesSlide${slideNum}.xml`,
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:notes xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:spTree>
      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
      <p:grpSpPr/>
      <p:sp>
        <p:nvSpPr><p:cNvPr id="2" name="Notes"/><p:cNvSpPr/><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr>
        <p:spPr/>
        <p:txBody>
          <a:bodyPr/>
          <a:lstStyle/>
          <a:p><a:r><a:rPr lang="en-US"/><a:t>${escapeXml(notesText)}</a:t></a:r></a:p>
        </p:txBody>
      </p:sp>
    </p:spTree>
  </p:cSld>
</p:notes>`,
      );
    }

    zip.file(
      `ppt/slides/_rels/slide${slideNum}.xml.rels`,
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${slideRels.join('\n  ')}
</Relationships>`,
    );

    zip.file(
      `ppt/slides/slide${slideNum}.xml`,
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:bg><p:bgPr><a:solidFill><a:srgbClr val="${bgHex}"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>
    <p:spTree>
      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
      <p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>
      ${elementsXml.join('\n      ')}
    </p:spTree>
  </p:cSld>
  <p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>
</p:sld>`,
    );
  }

  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="png" ContentType="image/png"/>
  <Default Extension="jpg" ContentType="image/jpeg"/>
  ${contentTypesOverrides.join('\n  ')}
</Types>`,
  );

  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/>
</Relationships>`,
  );

  zip.file(
    'ppt/_rels/presentation.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${presentationRels.join('\n  ')}
</Relationships>`,
  );

  zip.file(
    'ppt/presentation.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rIdMaster1"/></p:sldMasterIdLst>
  <p:sldIdLst>${sldIdLst.join('')}</p:sldIdLst>
  <p:sldSz cx="${slideW}" cy="${slideH}" type="custom"/>
  <p:notesSz cx="6858000" cy="9144000"/>
</p:presentation>`,
  );

  zip.file(
    'ppt/slideMasters/_rels/slideMaster1.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rIdLayout1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>
  <Relationship Id="rIdTheme1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/>
</Relationships>`,
  );

  zip.file(
    'ppt/slideMasters/slideMaster1.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld>
  <p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>
  <p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rIdLayout1"/></p:sldLayoutIdLst>
</p:sldMaster>`,
  );

  zip.file(
    'ppt/slideLayouts/_rels/slideLayout1.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rIdMaster1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/>
</Relationships>`,
  );

  zip.file(
    'ppt/slideLayouts/slideLayout1.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldLayout xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" type="blank" preserve="1">
  <p:cSld name="Blank"><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld>
</p:sldLayout>`,
  );

  zip.file(
    'ppt/theme/theme1.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Folio Theme">
  <a:themeElements>
    <a:clrScheme name="Folio">
      <a:dk1><a:srgbClr val="072D59"/></a:dk1>
      <a:lt1><a:srgbClr val="FFFFFF"/></a:lt1>
      <a:dk2><a:srgbClr val="0F4C81"/></a:dk2>
      <a:lt2><a:srgbClr val="F2F7FB"/></a:lt2>
      <a:accent1><a:srgbClr val="FD6E88"/></a:accent1>
      <a:accent2><a:srgbClr val="072D59"/></a:accent2>
      <a:accent3><a:srgbClr val="0F766E"/></a:accent3>
      <a:accent4><a:srgbClr val="D97706"/></a:accent4>
      <a:accent5><a:srgbClr val="7C3AED"/></a:accent5>
      <a:accent6><a:srgbClr val="2563EB"/></a:accent6>
      <a:hlink><a:srgbClr val="0F4C81"/></a:hlink>
      <a:folHlink><a:srgbClr val="5B21B6"/></a:folHlink>
    </a:clrScheme>
    <a:fontScheme name="Folio"><a:majorFont><a:latin typeface="Plus Jakarta Sans"/></a:majorFont><a:minorFont><a:latin typeface="Inter"/></a:minorFont></a:fontScheme>
    <a:fmtScheme name="Folio"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst><a:lnStyleLst><a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme>
  </a:themeElements>
</a:theme>`,
  );

  const blob = await zip.generateAsync({
    type: 'blob',
    mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  });
  return blob;
}

export async function exportSlidesAsPptx(title: string, pages: Page[]): Promise<Blob> {
  const blob = await buildPptxBlob(title, pages);
  triggerBlobDownload(blob, `${sanitizeExportFilename(title)}.pptx`);
  return blob;
}
