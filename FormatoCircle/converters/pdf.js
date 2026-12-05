/* Herramientas PDF. PDF-Lib, PDF.js, SheetJS y docx se cargan desde CDN. */
(function () {
  'use strict';

  window.H = window.H || {};
  var H = window.H;

  function pdfLib() {
    if (typeof window.requireLib === 'function') {
      window.requireLib('PDF-Lib', window.PDFLib);
    } else if (!window.PDFLib) {
      throw new Error('No se cargó la librería PDF-Lib.');
    }
  }

  function requirePdfJs() {
    if (typeof window.requireLib === 'function') {
      window.requireLib('PDF.js', window.pdfjsLib);
    } else if (!window.pdfjsLib) {
      throw new Error('No se cargó la librería PDF.js.');
    }
  }

  function requireXlsx() {
    if (typeof window.requireLib === 'function') {
      window.requireLib('SheetJS', window.XLSX);
    } else if (!window.XLSX) {
      throw new Error('No se cargó la librería SheetJS.');
    }
  }

  function requireDocx() {
    if (typeof window.requireLib === 'function') {
      window.requireLib('docx', window.docx && window.docx.Document);
    } else if (!window.docx || !window.docx.Document) {
      throw new Error('No se cargó la librería docx.');
    }
  }

  function ensureFiles(fs, minCount, msg) {
    var list = Array.isArray(fs) ? fs : Array.prototype.slice.call(fs || []);
    if (list.length < (minCount || 1)) {
      throw new Error(msg || 'Selecciona al menos un archivo para continuar.');
    }
    return list;
  }

  function assertHelper(fnName) {
    if (typeof window[fnName] !== 'function') {
      throw new Error('Falta la utilidad auxiliar "' + fnName + '" en converters/utils.js.');
    }
    return window[fnName];
  }

  function isPdfFile(file) {
    return Boolean(file && (file.type === 'application/pdf' || /\.pdf$/i.test(file.name || '')));
  }

  function reportProgress(opts, pct, msg) {
    if (opts && typeof opts.onProgress === 'function') {
      opts.onProgress(Math.max(0, Math.min(100, Math.round(pct))), msg);
    }
  }

  function computeBatchProgress(fileIdx, totalFiles, pageIdx, totalPages, maxPct) {
    var safePages = Math.max(1, totalPages || 1);
    var safeFiles = Math.max(1, totalFiles || 1);
    var pageFraction = Math.max(0, Math.min(1, pageIdx / safePages));
    var overallFraction = (fileIdx + pageFraction) / safeFiles;
    return overallFraction * (maxPct || 90);
  }

  function formatPdfPageText(items, pageNum) {
    var cleanItems = (items || []).filter(function (x) {
      return x && typeof x.str === 'string' && x.str.trim() !== '';
    });
    return '--- Página ' + pageNum + ' ---\n' + cleanItems.map(function (x) { return x.str; }).join(' ');
  }

  H['Imagen a PDF'] = async function (fs, opts) {
    pdfLib();
    var rasterFn = assertHelper('raster');
    var baseFn = assertHelper('base');
    var files = ensureFiles(fs, 1, 'Selecciona al menos una imagen para crear el PDF.');
    var doc = await window.PDFLib.PDFDocument.create();

    for (var i = 0; i < files.length; i++) {
      var f = files[i];
      reportProgress(
        opts,
        Math.round(((i + 1) / files.length) * 80),
        'Procesando imagen ' + (i + 1) + ' de ' + files.length + '...'
      );

      var img;
      if (f.type === 'image/png' || /\.png$/i.test(f.name || '')) {
        var pngBytes = new Uint8Array(await f.arrayBuffer());
        img = await doc.embedPng(pngBytes);
      } else {
        var r = await rasterFn(f, 'image/jpeg', 0.92);
        var blob = r && r.blob ? r.blob : r;
        var jpgBytes = new Uint8Array(await blob.arrayBuffer());
        img = await doc.embedJpg(jpgBytes);
      }

      var page = doc.addPage([595.28, 841.89]);
      var scale = Math.min(539 / img.width, 786 / img.height);
      var w = img.width * scale;
      var h = img.height * scale;
      page.drawImage(img, {
        x: (595.28 - w) / 2,
        y: (841.89 - h) / 2,
        width: w,
        height: h
      });
    }

    reportProgress(opts, 95, 'Generando archivo PDF...');
    var pdfBytes = await doc.save();
    var outName = (files.length === 1 ? baseFn(files[0]) : 'imagenes') + '.pdf';
    reportProgress(opts, 100, 'PDF generado.');
    return [{ b: new Blob([pdfBytes], { type: 'application/pdf' }), n: outName }];
  };

  H['Unir PDF'] = async function (fs, opts) {
    pdfLib();
    var files = ensureFiles(fs, 2, 'Selecciona dos o más archivos PDF.');
    var out = await window.PDFLib.PDFDocument.create();

    for (var i = 0; i < files.length; i++) {
      var f = files[i];
      if (!isPdfFile(f)) {
        throw new Error('Todos los archivos deben ser PDF. Revisa: ' + (f.name || 'archivo'));
      }
      reportProgress(
        opts,
        Math.round(((i + 1) / files.length) * 85),
        'Uniendo PDF ' + (i + 1) + ' de ' + files.length + '...'
      );
      var src = await window.PDFLib.PDFDocument.load(await f.arrayBuffer());
      var pages = await out.copyPages(src, src.getPageIndices());
      pages.forEach(function (pg) { out.addPage(pg); });
    }

    var mergedBytes = await out.save();
    reportProgress(opts, 100, 'PDFs unidos.');
    return [{ b: new Blob([mergedBytes], { type: 'application/pdf' }), n: 'PDF-unidos.pdf' }];
  };

  H['Dividir PDF'] = async function (fs, opts) {
    pdfLib();
    var baseFn = assertHelper('base');
    var files = ensureFiles(fs, 1, 'Selecciona al menos un archivo PDF para dividir.');
    var out = [];

    for (var fIdx = 0; fIdx < files.length; fIdx++) {
      var f = files[fIdx];
      if (!isPdfFile(f)) {
        throw new Error('El archivo "' + (f.name || 'seleccionado') + '" no es un PDF válido.');
      }
      var src = await window.PDFLib.PDFDocument.load(await f.arrayBuffer());
      var pageCount = src.getPageCount();

      for (var i = 0; i < pageCount; i++) {
        reportProgress(
          opts,
          computeBatchProgress(fIdx, files.length, i + 1, pageCount, 90),
          'Extrayendo página ' + (i + 1) + ' de ' + pageCount + ' (' + f.name + ')...'
        );
        var one = await window.PDFLib.PDFDocument.create();
        var pages = await one.copyPages(src, [i]);
        one.addPage(pages[0]);
        out.push({
          b: new Blob([await one.save()], { type: 'application/pdf' }),
          n: baseFn(f) + '-pagina-' + (i + 1) + '.pdf'
        });
      }
    }

    reportProgress(opts, 100, 'Páginas extraídas.');
    return out;
  };

  H['Comprimir PDF'] = async function (fs, opts) {
    pdfLib();
    var baseFn = assertHelper('base');
    var files = ensureFiles(fs, 1, 'Selecciona al menos un archivo PDF para optimizar.');
    var out = [];

    for (var i = 0; i < files.length; i++) {
      var f = files[i];
      if (!isPdfFile(f)) {
        throw new Error('El archivo "' + (f.name || 'seleccionado') + '" no es un PDF válido.');
      }
      reportProgress(
        opts,
        Math.round(((i + 1) / files.length) * 90),
        'Optimizando "' + f.name + '"...'
      );
      var doc = await window.PDFLib.PDFDocument.load(await f.arrayBuffer());
      var bytes = await doc.save({ useObjectStreams: true, addDefaultPage: false });
      out.push({
        b: new Blob([bytes], { type: 'application/pdf' }),
        n: baseFn(f) + '-optimizado.pdf'
      });
    }

    reportProgress(opts, 100, 'PDF optimizado.');
    return out;
  };

  H['Extraer texto del PDF'] = async function (fs, opts) {
    requirePdfJs();
    var baseFn = assertHelper('base');
    var files = ensureFiles(fs, 1, 'Selecciona al menos un archivo PDF para extraer texto.');
    var out = [];

    for (var fIdx = 0; fIdx < files.length; fIdx++) {
      var f = files[fIdx];
      if (!isPdfFile(f)) {
        throw new Error('El archivo "' + (f.name || 'seleccionado') + '" no es un PDF válido.');
      }
      var pdf = await window.pdfjsLib.getDocument({ data: await f.arrayBuffer() }).promise;
      var txt = [];

      for (var i = 1; i <= pdf.numPages; i++) {
        reportProgress(
          opts,
          computeBatchProgress(fIdx, files.length, i, pdf.numPages, 90),
          'Leyendo página ' + i + ' de ' + pdf.numPages + ' (' + f.name + ')...'
        );
        var page = await pdf.getPage(i);
        var content = await page.getTextContent();
        txt.push(formatPdfPageText(content.items, i));
      }

      out.push({
        b: new Blob([txt.join('\n\n')], { type: 'text/plain;charset=utf-8' }),
        n: baseFn(f) + '.txt'
      });
    }

    reportProgress(opts, 100, 'Texto extraído.');
    return out;
  };

  H['PDF a TXT'] = async function (fs, opts) {
    return H['Extraer texto del PDF'](fs, opts);
  };

  H['Frente y reverso en A4'] = async function (fs, opts) {
    pdfLib();
    var rasterFn = assertHelper('raster');
    var files = ensureFiles(fs, 2, 'Selecciona dos imágenes: primero el frente y luego el reverso.');
    var doc = await window.PDFLib.PDFDocument.create();
    var page = doc.addPage([595.28, 841.89]);

    for (var i = 0; i < 2; i++) {
      reportProgress(
        opts,
        i === 0 ? 40 : 80,
        'Colocando ' + (i === 0 ? 'frente' : 'reverso') + ' en hoja A4...'
      );
      var r = await rasterFn(files[i], 'image/jpeg', 0.92);
      var blob = r && r.blob ? r.blob : r;
      var img = await doc.embedJpg(new Uint8Array(await blob.arrayBuffer()));
      var scale = Math.min(243 / img.width, 153 / img.height);
      var w = img.width * scale;
      var h = img.height * scale;
      page.drawImage(img, {
        x: (595.28 - w) / 2,
        y: 841.89 - (120 + i * 193) - h,
        width: w,
        height: h
      });
    }

    reportProgress(opts, 100, 'Hoja A4 lista.');
    return [{ b: new Blob([await doc.save()], { type: 'application/pdf' }), n: 'DNI-frente-reverso-A4.pdf' }];
  };

  H['PDF a imágenes'] = async function (fs, opts) {
    requirePdfJs();
    var cvFn = assertHelper('cv');
    var baseFn = assertHelper('base');
    var files = ensureFiles(fs, 1, 'Selecciona al menos un archivo PDF para convertir a imágenes.');
    var out = [];

    for (var fIdx = 0; fIdx < files.length; fIdx++) {
      var f = files[fIdx];
      if (!isPdfFile(f)) {
        throw new Error('El archivo "' + (f.name || 'seleccionado') + '" no es un PDF válido.');
      }
      var pdf = await window.pdfjsLib.getDocument({ data: await f.arrayBuffer() }).promise;

      for (var i = 1; i <= pdf.numPages; i++) {
        reportProgress(
          opts,
          computeBatchProgress(fIdx, files.length, i, pdf.numPages, 90),
          'Renderizando página ' + i + ' de ' + pdf.numPages + ' (' + f.name + ')...'
        );
        var page = await pdf.getPage(i);
        var vp = page.getViewport({ scale: 1.5 });
        var c = document.createElement('canvas');
        c.width = vp.width;
        c.height = vp.height;
        await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
        out.push({
          b: await cvFn(c, 'image/png'),
          n: baseFn(f) + '-pagina-' + i + '.png'
        });
      }
    }

    reportProgress(opts, 100, 'Imágenes generadas.');
    return out;
  };

  /* Exportaciones desde PDF: texto recuperable, no OCR ni reconstrucción exacta del diseño. */
  H['PDF a Excel'] = async function (fs, opts) {
    requirePdfJs();
    requireXlsx();
    var baseFn = assertHelper('base');
    var files = ensureFiles(fs, 1, 'Selecciona al menos un archivo PDF para exportar a Excel.');
    var out = [];

    for (var fIdx = 0; fIdx < files.length; fIdx++) {
      var f = files[fIdx];
      if (!isPdfFile(f)) {
        throw new Error('El archivo "' + (f.name || 'seleccionado') + '" no es un PDF válido.');
      }
      var pdf = await window.pdfjsLib.getDocument({ data: await f.arrayBuffer() }).promise;
      var rows = [];

      for (var i = 1; i <= pdf.numPages; i++) {
        reportProgress(
          opts,
          computeBatchProgress(fIdx, files.length, i, pdf.numPages, 90),
          'Extrayendo filas de página ' + i + ' (' + f.name + ')...'
        );
        var page = await pdf.getPage(i);
        var c = await page.getTextContent();
        var items = (c.items || [])
          .filter(function (x) { return x.str && x.str.trim(); })
          .sort(function (a, b) {
            return Math.abs(a.transform[5] - b.transform[5]) < 3
              ? a.transform[4] - b.transform[4]
              : b.transform[5] - a.transform[5];
          });

        var grouped = [];
        items.forEach(function (x) {
          var y = Math.round(x.transform[5] / 4) * 4;
          var found = grouped.find(function (r) { return r.y === y; });
          if (!found) {
            found = { y: y, cells: [] };
            grouped.push(found);
          }
          found.cells.push({ x: x.transform[4], t: x.str.trim() });
        });

        grouped.forEach(function (r) {
          rows.push(['Página ' + i].concat(
            r.cells.sort(function (a, b) { return a.x - b.x; }).map(function (z) { return z.t; })
          ));
        });
      }

      var wb = window.XLSX.utils.book_new();
      var ws = window.XLSX.utils.aoa_to_sheet(rows.length ? rows : [['Sin texto recuperable en el PDF']]);
      window.XLSX.utils.book_append_sheet(wb, ws, 'Texto recuperado');
      out.push({
        b: new Blob([window.XLSX.write(wb, { bookType: 'xlsx', type: 'array' })], {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        }),
        n: baseFn(f) + '-recuperado.xlsx'
      });
    }

    reportProgress(opts, 100, 'Excel generado.');
    return out;
  };

  H['PDF a Word'] = async function (fs, opts) {
    requirePdfJs();
    requireDocx();
    var baseFn = assertHelper('base');
    var files = ensureFiles(fs, 1, 'Selecciona al menos un archivo PDF para exportar a Word.');
    var out = [];

    for (var fIdx = 0; fIdx < files.length; fIdx++) {
      var f = files[fIdx];
      if (!isPdfFile(f)) {
        throw new Error('El archivo "' + (f.name || 'seleccionado') + '" no es un PDF válido.');
      }
      var pdf = await window.pdfjsLib.getDocument({ data: await f.arrayBuffer() }).promise;
      var paras = [];

      for (var i = 1; i <= pdf.numPages; i++) {
        reportProgress(
          opts,
          computeBatchProgress(fIdx, files.length, i, pdf.numPages, 90),
          'Construyendo sección de página ' + i + ' (' + f.name + ')...'
        );
        var page = await pdf.getPage(i);
        var c = await page.getTextContent();
        var pageText = (c.items || []).map(function (x) { return x.str; }).join(' ');
        paras.push(new window.docx.Paragraph({ text: 'Página ' + i, bold: true }));
        paras.push(new window.docx.Paragraph(pageText));
      }

      var d = new window.docx.Document({ sections: [{ children: paras }] });
      var blob = await window.docx.Packer.toBlob(d);
      out.push({
        b: blob,
        n: baseFn(f) + '-editable.docx'
      });
    }

    reportProgress(opts, 100, 'Documento Word generado.');
    return out;
  };
})();
