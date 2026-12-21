/* Creazione di file Word (.docx), Excel (.xlsx) e PowerPoint (.pptx) direttamente nel telefono.
   Nessuna libreria: i tre formati sono archivi zip di file XML, qui scritti a mano. */
(function () {
  const enc = new TextEncoder();
  const X = s => String(s == null ? '' : s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  /* ---- zip (senza compressione) ---- */
  const TAB = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(b) { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = TAB[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function zip(files) {
    const parti = [], centrale = []; let pos = 0;
    const d = new Date(), ora = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), dat = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    files.forEach(f => {
      const nome = enc.encode(f[0]), dati = typeof f[1] === 'string' ? enc.encode(f[1]) : f[1], crc = crc32(dati);
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
      h.setUint16(10, ora, true); h.setUint16(12, dat, true); h.setUint32(14, crc, true); h.setUint32(18, dati.length, true); h.setUint32(22, dati.length, true);
      h.setUint16(26, nome.length, true); h.setUint16(28, 0, true);
      parti.push(new Uint8Array(h.buffer), nome, dati);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true);
      c.setUint16(12, ora, true); c.setUint16(14, dat, true); c.setUint32(16, crc, true); c.setUint32(20, dati.length, true); c.setUint32(24, dati.length, true);
      c.setUint16(28, nome.length, true); c.setUint32(42, pos, true);
      centrale.push(new Uint8Array(c.buffer), nome);
      pos += 30 + nome.length + dati.length;
    });
    let dim = 0; centrale.forEach(p => { dim += p.length; });
    const e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, dim, true); e.setUint32(16, pos, true);
    const tutto = parti.concat(centrale, [new Uint8Array(e.buffer)]);
    let tot = 0; tutto.forEach(p => { tot += p.length; });
    const out = new Uint8Array(tot); let o = 0; tutto.forEach(p => { out.set(p, o); o += p.length; });
    return out;
  }
  const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const PKGREL = 'http://schemas.openxmlformats.org/package/2006/relationships';
  const CT = 'http://schemas.openxmlformats.org/package/2006/content-types';

  /* ---- Word ---- */
  function run(t, o) {
    o = o || {};
    return '<w:r><w:rPr>' + (o.b ? '<w:b/>' : '') + (o.i ? '<w:i/>' : '') + (o.col ? '<w:color w:val="' + o.col + '"/>' : '') + (o.sz ? '<w:sz w:val="' + o.sz + '"/>' : '') + '</w:rPr><w:t xml:space="preserve">' + X(t) + '</w:t></w:r>';
  }
  function inline(t, base) {   // **grassetto** dentro una riga
    return String(t).split(/(\*\*[^*]+\*\*)/).filter(Boolean).map(p => /^\*\*[^*]+\*\*$/.test(p) ? run(p.slice(2, -2), Object.assign({}, base, { b: true })) : run(p, base)).join('');
  }
  function par(contenuto, o) {
    o = o || {};
    return '<w:p><w:pPr>' + (o.ind ? '<w:ind w:left="' + o.ind + '" w:hanging="' + (o.hang || 0) + '"/>' : '') + '<w:spacing w:before="' + (o.pre || 0) + '" w:after="' + (o.post == null ? 120 : o.post) + '" w:line="276" w:lineRule="auto"/></w:pPr>' + contenuto + '</w:p>';
  }
  function docx(titolo, testo) {
    let corpo = par(run(titolo, { b: true, sz: 40, col: '4B2A99' }), { post: 240 });
    String(testo || '').split('\n').forEach(r => {
      const t = r.replace(/\s+$/, '');
      if (!t.trim()) return;
      let m;
      if ((m = /^###\s+(.*)$/.exec(t))) corpo += par(run(m[1], { b: true, sz: 24 }), { pre: 160 });
      else if ((m = /^##\s+(.*)$/.exec(t))) corpo += par(run(m[1], { b: true, sz: 28, col: '4B2A99' }), { pre: 200 });
      else if ((m = /^#\s+(.*)$/.exec(t))) corpo += par(run(m[1], { b: true, sz: 32, col: '4B2A99' }), { pre: 240 });
      else if ((m = /^\s*[-*•]\s+(.*)$/.exec(t))) corpo += par(run('•\u00A0\u00A0') + inline(m[1]), { ind: 540, hang: 270, post: 60 });
      else if ((m = /^\s*(\d+)[.)]\s+(.*)$/.exec(t))) corpo += par(run(m[1] + '.\u00A0') + inline(m[2]), { ind: 540, hang: 360, post: 60 });
      else corpo += par(inline(t));
    });
    const ns = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
    return zip([
      ['[Content_Types].xml', XML + '<Types xmlns="' + CT + '"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'],
      ['_rels/.rels', XML + '<Relationships xmlns="' + PKGREL + '"><Relationship Id="rId1" Type="' + REL + '/officeDocument" Target="word/document.xml"/></Relationships>'],
      ['word/document.xml', XML + '<w:document ' + ns + '><w:body>' + corpo + '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1417" w:right="1134" w:bottom="1134" w:left="1134" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>']
    ]);
  }

  /* ---- Excel ---- */
  function colonna(i) { let s = ''; for (i++; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; }
  function xlsx(titolo, righe) {
    righe = (Array.isArray(righe) ? righe : []).slice(0, 1000).map(r => (Array.isArray(r) ? r : [r]).slice(0, 50));
    const larg = []; righe.forEach(r => r.forEach((c, i) => { larg[i] = Math.max(larg[i] || 8, Math.min(50, String(c == null ? '' : c).length + 3)); }));
    let dati = '';
    righe.forEach((r, ri) => {
      dati += '<row r="' + (ri + 1) + '">';
      r.forEach((c, ci) => {
        const rif = colonna(ci) + (ri + 1), stile = ri === 0 ? ' s="1"' : '';
        if (c == null || c === '') return;
        if (typeof c === 'number' && isFinite(c)) dati += '<c r="' + rif + '"' + stile + '><v>' + c + '</v></c>';
        else if (typeof c === 'string' && /^=/.test(c)) dati += '<c r="' + rif + '"' + stile + '><f>' + X(c.slice(1)) + '</f></c>';
        else if (typeof c === 'string' && /^-?\d+([.,]\d+)?$/.test(c.trim()) && ri > 0) dati += '<c r="' + rif + '"><v>' + c.trim().replace(',', '.') + '</v></c>';
        else dati += '<c r="' + rif + '" t="inlineStr"' + stile + '><is><t xml:space="preserve">' + X(c) + '</t></is></c>';
      });
      dati += '</row>';
    });
    const cols = larg.length ? '<cols>' + larg.map((w, i) => '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>').join('') + '</cols>' : '';
    const nomeFoglio = X(String(titolo || 'Foglio1').replace(/[\\\/?*\[\]:]/g, ' ').slice(0, 31) || 'Foglio1');
    return zip([
      ['[Content_Types].xml', XML + '<Types xmlns="' + CT + '"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>'],
      ['_rels/.rels', XML + '<Relationships xmlns="' + PKGREL + '"><Relationship Id="rId1" Type="' + REL + '/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
      ['xl/workbook.xml', XML + '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="' + REL + '"><sheets><sheet name="' + nomeFoglio + '" sheetId="1" r:id="rId1"/></sheets></workbook>'],
      ['xl/_rels/workbook.xml.rels', XML + '<Relationships xmlns="' + PKGREL + '"><Relationship Id="rId1" Type="' + REL + '/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="' + REL + '/styles" Target="styles.xml"/></Relationships>'],
      ['xl/styles.xml', XML + '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF6F42E0"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'],
      ['xl/worksheets/sheet1.xml', XML + '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' + cols + '<sheetData>' + dati + '</sheetData></worksheet>']
    ]);
  }

  /* ---- PowerPoint ---- */
  const A = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"', R = 'xmlns:r="' + REL + '"', P = 'xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
  const W = 12192000, H = 6858000;
  function casella(id, nome, x, y, w, h, paragrafi) {
    return '<p:sp><p:nvSpPr><p:cNvPr id="' + id + '" name="' + nome + '"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="' + x + '" y="' + y + '"/><a:ext cx="' + w + '" cy="' + h + '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr><p:txBody><a:bodyPr wrap="square" rtlCol="0" anchor="t"><a:normAutofit/></a:bodyPr><a:lstStyle/>' + paragrafi + '</p:txBody></p:sp>';
  }
  const pp = (t, sz, col, b, punto) => '<a:p><a:pPr' + (punto ? ' marL="342900" indent="-342900"' : '') + '>' + (punto ? '<a:spcBef><a:spcPts val="1000"/></a:spcBef><a:buFont typeface="Arial"/><a:buChar char="•"/>' : '') + '</a:pPr><a:r><a:rPr lang="it-IT" sz="' + sz + '"' + (b ? ' b="1"' : '') + ' dirty="0"><a:solidFill><a:srgbClr val="' + col + '"/></a:solidFill></a:rPr><a:t>' + X(t) + '</a:t></a:r></a:p>';
  function slideXml(contenuto, sfondo) {
    return XML + '<p:sld ' + A + ' ' + R + ' ' + P + '><p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="' + sfondo + '"/></a:solidFill><a:effectLst/></p:bgPr></p:bg><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>' + contenuto + '</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>';
  }
  function pptx(titolo, slide) {
    slide = (Array.isArray(slide) ? slide : []).slice(0, 40);
    const sl = [];
    sl.push(slideXml(
      '<p:sp><p:nvSpPr><p:cNvPr id="2" name="Barra"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="800000" y="3350000"/><a:ext cx="1600000" cy="70000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:solidFill><a:srgbClr val="C7A2FF"/></a:solidFill><a:ln><a:noFill/></a:ln></p:spPr></p:sp>' +
      casella(3, 'Titolo', 800000, 1700000, W - 1600000, 1500000, pp(titolo, 4800, 'FFFFFF', true)), '2A1A4A'));
    slide.forEach(s => {
      const punti = (Array.isArray(s.punti) ? s.punti : (s.testo ? String(s.testo).split('\n') : [])).filter(x => String(x).trim()).slice(0, 8);
      const n = punti.join(' ').length, sz = n > 500 ? 1800 : n > 300 ? 2200 : 2600;
      sl.push(slideXml(
        '<p:sp><p:nvSpPr><p:cNvPr id="2" name="Barra"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + W + '" cy="1100000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:solidFill><a:srgbClr val="6F42E0"/></a:solidFill><a:ln><a:noFill/></a:ln></p:spPr></p:sp>' +
        casella(3, 'Titolo', 600000, 200000, W - 1200000, 800000, pp(s.titolo || '', 3200, 'FFFFFF', true)) +
        casella(4, 'Contenuto', 700000, 1500000, W - 1400000, H - 2100000, punti.map(t => pp(String(t).replace(/^\s*[-*•]\s+/, ''), sz, '2A1A4A', false, true)).join('') || pp(' ', sz, '2A1A4A')), 'FFFFFF'));
    });
    const n = sl.length;
    const files = [
      ['[Content_Types].xml', XML + '<Types xmlns="' + CT + '"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/><Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/><Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>' + sl.map((_, i) => '<Override PartName="/ppt/slides/slide' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>').join('') + '</Types>'],
      ['_rels/.rels', XML + '<Relationships xmlns="' + PKGREL + '"><Relationship Id="rId1" Type="' + REL + '/officeDocument" Target="ppt/presentation.xml"/></Relationships>'],
      ['ppt/presentation.xml', XML + '<p:presentation ' + A + ' ' + R + ' ' + P + '><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>' + sl.map((_, i) => '<p:sldId id="' + (256 + i) + '" r:id="rId' + (i + 3) + '"/>').join('') + '</p:sldIdLst><p:sldSz cx="' + W + '" cy="' + H + '"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>'],
      ['ppt/_rels/presentation.xml.rels', XML + '<Relationships xmlns="' + PKGREL + '"><Relationship Id="rId1" Type="' + REL + '/slideMaster" Target="slideMasters/slideMaster1.xml"/><Relationship Id="rId2" Type="' + REL + '/theme" Target="theme/theme1.xml"/>' + sl.map((_, i) => '<Relationship Id="rId' + (i + 3) + '" Type="' + REL + '/slide" Target="slides/slide' + (i + 1) + '.xml"/>').join('') + '</Relationships>'],
      ['ppt/slideMasters/slideMaster1.xml', XML + '<p:sldMaster ' + A + ' ' + R + ' ' + P + '><p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr></p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>'],
      ['ppt/slideMasters/_rels/slideMaster1.xml.rels', XML + '<Relationships xmlns="' + PKGREL + '"><Relationship Id="rId1" Type="' + REL + '/slideLayout" Target="../slideLayouts/slideLayout1.xml"/><Relationship Id="rId2" Type="' + REL + '/theme" Target="../theme/theme1.xml"/></Relationships>'],
      ['ppt/slideLayouts/slideLayout1.xml', XML + '<p:sldLayout ' + A + ' ' + R + ' ' + P + ' type="blank" preserve="1"><p:cSld name="Vuoto"><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr></p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>'],
      ['ppt/slideLayouts/_rels/slideLayout1.xml.rels', XML + '<Relationships xmlns="' + PKGREL + '"><Relationship Id="rId1" Type="' + REL + '/slideMaster" Target="../slideMasters/slideMaster1.xml"/></Relationships>'],
      ['ppt/theme/theme1.xml', XML + '<a:theme ' + A + ' name="Orbis"><a:themeElements><a:clrScheme name="Orbis"><a:dk1><a:srgbClr val="2A1A4A"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="37216A"/></a:dk2><a:lt2><a:srgbClr val="F4EEFF"/></a:lt2><a:accent1><a:srgbClr val="6F42E0"/></a:accent1><a:accent2><a:srgbClr val="9B6BFF"/></a:accent2><a:accent3><a:srgbClr val="C7A2FF"/></a:accent3><a:accent4><a:srgbClr val="6EE7B7"/></a:accent4><a:accent5><a:srgbClr val="FF7A9C"/></a:accent5><a:accent6><a:srgbClr val="FBD75B"/></a:accent6><a:hlink><a:srgbClr val="6F42E0"/></a:hlink><a:folHlink><a:srgbClr val="9B6BFF"/></a:folHlink></a:clrScheme><a:fontScheme name="Orbis"><a:majorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme><a:fmtScheme name="Orbis"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst><a:lnStyleLst><a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="19050"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="28575"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>']
    ];
    sl.forEach((x, i) => {
      files.push(['ppt/slides/slide' + (i + 1) + '.xml', x]);
      files.push(['ppt/slides/_rels/slide' + (i + 1) + '.xml.rels', XML + '<Relationships xmlns="' + PKGREL + '"><Relationship Id="rId1" Type="' + REL + '/slideLayout" Target="../slideLayouts/slideLayout1.xml"/></Relationships>']);
    });
    return zip(files);
  }

  const MIME = { word: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', excel: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', ppt: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' };
  const EST = { word: 'docx', excel: 'xlsx', ppt: 'pptx' };
  function crea(spec) {
    const tipo = ({ word: 'word', docx: 'word', excel: 'excel', xlsx: 'excel', ppt: 'ppt', pptx: 'ppt', powerpoint: 'ppt' })[String(spec.tipo || '').toLowerCase()];
    if (!tipo) return null;
    const titolo = String(spec.titolo || 'Documento').trim().slice(0, 80) || 'Documento';
    let dati;
    if (tipo === 'word') dati = docx(titolo, spec.contenuto || spec.testo || '');
    else if (tipo === 'excel') dati = xlsx(titolo, spec.righe || spec.tabella || []);
    else dati = pptx(titolo, spec.slide || []);
    const nome = titolo.replace(/[^\p{L}\p{N} ._-]/gu, '').trim().slice(0, 60) || 'Orbis';
    return { nome: nome + '.' + EST[tipo], mime: MIME[tipo], dati, tipo };
  }
  const api = { crea, docx, xlsx, pptx, zip };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else window.OrbisFile = api;
})();
