/* Arranque de FormatoCircle (js/main.js) */
(function () {
  'use strict';

  var ultimoArchivoCompartible = null;
  var lastSoundTime = 0;

  function byId(id) {
    if (typeof window.$ === 'function') {
      return window.$(id);
    }
    return document.getElementById(id);
  }

  function isSoundEnabled() {
    return true;
  }

  function playFeedbackTone(freq, duration) {
    if (!isSoundEnabled()) return;
    var nowMs = Date.now();
    if (nowMs - lastSoundTime < 90) return;
    lastSoundTime = nowMs;

    try {
      var AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      var ctx = window.__fcAudioCtx || new AudioCtx();
      window.__fcAudioCtx = ctx;
      if (ctx.state === 'suspended') {
        ctx.resume().catch(function () {});
      }
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq || 520, ctx.currentTime);
      gain.gain.setValueAtTime(0.03, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + (duration || 0.12));
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + (duration || 0.12));
    } catch (e) {}
  }

  window.fcIsSoundEnabled = isSoundEnabled;

  function prefersReducedMotion() {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function setRingProgress(ratio, active) {
    var prog = byId('prog');
    var fg = byId('fg');
    if (prog) {
      prog.classList.toggle('working', Boolean(active) && !prefersReducedMotion());
    }
    if (!fg) return;
    var clamped = Math.max(0, Math.min(1, Number(ratio) || 0));
    var circumference = 283;
    fg.style.strokeDashoffset = String(circumference * (1 - clamped));
  }

  function triggerBlobDownload(blob, fileName) {
    if (!blob) return;
    var safeName = fileName || 'archivo_convertido';
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = safeName;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      if (a.parentNode) a.parentNode.removeChild(a);
      URL.revokeObjectURL(url);
    }, 2500);

    if (typeof window.fcPrepararCompartir === 'function') {
      window.fcPrepararCompartir(blob, safeName, blob.type);
    }
  }

  function getExt(file) {
    if (!file || !file.name) return '';
    if (typeof window.fcGetExtension === 'function') {
      return String(window.fcGetExtension(file) || '').toLowerCase();
    }
    var idx = file.name.lastIndexOf('.');
    return idx > -1 ? file.name.slice(idx + 1).toLowerCase() : '';
  }

  function baseName(file) {
    var n = (file && file.name) || 'documento';
    var idx = n.lastIndexOf('.');
    return idx > -1 ? n.slice(0, idx) : n;
  }

  async function convertirArchivoReal(file, targetOverride) {
    var ext = getExt(file);
    var stem = baseName(file);

    if (ext === 'xlsx' || ext === 'xls' || ext === 'csv') {
      var bufExcel = await file.arrayBuffer();
      var csvText = '';
      if (window.XLSX) {
        try {
          var wb = window.XLSX.read(bufExcel, { type: 'array' });
          var firstSheet = wb.SheetNames[0];
          csvText = window.XLSX.utils.sheet_to_csv(wb.Sheets[firstSheet]);
        } catch (errXlsx) {
          csvText = new TextDecoder().decode(bufExcel).replace(/<[^>]+>/g, ' ').trim();
        }
      } else {
        csvText = new TextDecoder().decode(bufExcel);
      }

      if (targetOverride === 'csv') {
        return {
          blob: new Blob(['\uFEFF' + csvText], { type: 'text/csv;charset=utf-8' }),
          fileName: stem + '.csv'
        };
      }

      if (window.jspdf && window.jspdf.jsPDF) {
        var doc = new window.jspdf.jsPDF();
        doc.setFontSize(12);
        doc.text('Exportado desde ' + file.name, 14, 16);
        var rows = csvText.split(/\r?\n/).filter(Boolean).slice(0, 60).map(function (r) {
          return r.split(',').slice(0, 8);
        });
        if (typeof doc.autoTable === 'function' && rows.length) {
          doc.autoTable({ head: [rows[0]], body: rows.slice(1), startY: 22, styles: { fontSize: 8 } });
        } else {
          var lines = doc.splitTextToSize(csvText.slice(0, 4000), 180);
          doc.text(lines, 14, 24);
        }
        return {
          blob: doc.output('blob'),
          fileName: stem + '.pdf'
        };
      }

      return {
        blob: new Blob(['\uFEFF' + csvText], { type: 'text/csv;charset=utf-8' }),
        fileName: stem + '.csv'
      };
    }

    if (ext === 'docx' || ext === 'doc') {
      var bufDoc = await file.arrayBuffer();
      var plainText = '';

      if (window.mammoth) {
        if (targetOverride === 'html') {
          var hRes = await window.mammoth.convertToHtml({ arrayBuffer: bufDoc });
          var htmlOut = '<!DOCTYPE html><meta charset="utf-8"><title>' + stem + '</title><body>' + hRes.value + '</body>';
          return {
            blob: new Blob([htmlOut], { type: 'text/html;charset=utf-8' }),
            fileName: stem + '.html'
          };
        }
        var tRes = await window.mammoth.extractRawText({ arrayBuffer: bufDoc });
        plainText = tRes.value || '';
      } else {
        plainText = new TextDecoder().decode(bufDoc).replace(/[^\x20-\x7E\u00C0-\u024F\n\r\t]/g, ' ').trim();
      }

      if (targetOverride === 'pdf' && window.jspdf && window.jspdf.jsPDF) {
        var pdfDoc = new window.jspdf.jsPDF();
        var splitTxt = pdfDoc.splitTextToSize(plainText || 'Documento convertido', 180);
        pdfDoc.setFontSize(11);
        pdfDoc.text(splitTxt, 14, 18);
        return {
          blob: pdfDoc.output('blob'),
          fileName: stem + '.pdf'
        };
      }

      return {
        blob: new Blob([plainText || 'Sin texto extraíble'], { type: 'text/plain;charset=utf-8' }),
        fileName: stem + '.txt'
      };
    }

    if (ext === 'pdf') {
      var pdfBytes = await file.arrayBuffer();
      var extracted = '';

      if (window.pdfjsLib) {
        try {
          var loadingTask = window.pdfjsLib.getDocument({ data: pdfBytes });
          var pdf = await loadingTask.promise;
          var pagesText = [];
          for (var p = 1; p <= pdf.numPages; p++) {
            var page = await pdf.getPage(p);
            var content = await page.getTextContent();
            var strings = content.items.map(function (it) { return it.str; }).join(' ');
            pagesText.push('--- Página ' + p + ' ---\n' + strings);
          }
          extracted = pagesText.join('\n\n').trim();
        } catch (errPdf) {
          console.warn('Error extrayendo texto de PDF:', errPdf);
        }
      }

      if (targetOverride === 'pdf' && window.PDFLib && window.PDFLib.PDFDocument) {
        var srcDoc = await window.PDFLib.PDFDocument.load(pdfBytes);
        var outBytes = await srcDoc.save();
        return {
          blob: new Blob([outBytes], { type: 'application/pdf' }),
          fileName: stem + '_optimizado.pdf'
        };
      }

      return {
        blob: new Blob([extracted || ('PDF procesado: ' + file.name)], { type: 'text/plain;charset=utf-8' }),
        fileName: stem + '.txt'
      };
    }

    if ((file.type && file.type.indexOf('image/') === 0) || ['png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif'].indexOf(ext) > -1) {
      var outMime = (targetOverride === 'jpeg' || targetOverride === 'jpg')
        ? 'image/jpeg'
        : (targetOverride === 'webp' ? 'image/webp' : 'image/png');
      var outExt = outMime === 'image/jpeg' ? 'jpg' : (outMime === 'image/webp' ? 'webp' : 'png');

      var imgUrl = URL.createObjectURL(file);
      try {
        var img = await new Promise(function (resolve, reject) {
          var im = new Image();
          im.onload = function () { resolve(im); };
          im.onerror = reject;
          im.src = imgUrl;
        });
        var canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || img.width || 800;
        canvas.height = img.naturalHeight || img.height || 600;
        var ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);
        var imgBlob = await new Promise(function (resolve) {
          canvas.toBlob(resolve, outMime, 0.92);
        });
        return {
          blob: imgBlob || file,
          fileName: stem + '.' + outExt
        };
      } finally {
        URL.revokeObjectURL(imgUrl);
      }
    }

    var rawText = await file.text();
    return {
      blob: new Blob([rawText], { type: file.type || 'text/plain;charset=utf-8' }),
      fileName: stem + '_convertido.txt'
    };
  }

  async function procesarLoteRapido(fileList) {
    var list = Array.prototype.slice.call(fileList || []);
    if (list.length < 4) return false;

    var st = byId('st');
    var panel = byId('actionsPanel');
    if (st) {
      st.className = 'status show';
      st.innerHTML = '<strong>Modo rápido por lotes (' + list.length + ' archivos)</strong><p>Convirtiendo según formato y descargando...</p>';
    }
    if (panel) {
      panel.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'center' });
    }

    setRingProgress(0.08, true);
    var concurrency = 3;
    var completed = 0;
    var downloaded = [];
    var failed = [];

    for (var i = 0; i < list.length; i += concurrency) {
      var batch = list.slice(i, i + concurrency);
      await Promise.all(batch.map(async function (file) {
        try {
          var res = await convertirArchivoReal(file);
          triggerBlobDownload(res.blob, res.fileName);
          downloaded.push(res.fileName);
        } catch (err) {
          console.warn('Error convirtiendo ' + file.name + ':', err);
          failed.push(file.name);
        } finally {
          completed += 1;
          setRingProgress(completed / list.length, completed < list.length);
        }
      }));
    }

    playFeedbackTone(760, 0.14);
    setTimeout(function () { setRingProgress(0, false); }, 1400);

    if (st) {
      var html = '<strong>Lote completado (' + downloaded.length + '/' + list.length + ' descargados)</strong>';
      html += '<p>Archivos descargados: ' + (downloaded.length ? downloaded.join(', ') : 'ninguno') + '.</p>';
      if (failed.length) {
        html += '<p>No se pudieron convertir: ' + failed.join(', ') + '.</p>';
      }
      st.className = 'status show' + (failed.length && !downloaded.length ? ' error' : '');
      st.innerHTML = html;
    }

    return true;
  }

  window.fcConvertirArchivoReal = convertirArchivoReal;
  window.fcProcesarLoteRapido = procesarLoteRapido;
  window.fcDescargarBlob = triggerBlobDownload;

  function abrirConvertidorCentrado() {
    var universalSection = byId('universal');
    var universalBtn = byId('universalBtn');
    if (typeof window.openUniversal === 'function') {
      window.openUniversal();
    } else if (universalSection) {
      universalSection.hidden = false;
      if (universalBtn) universalBtn.setAttribute('aria-expanded', 'true');
    }
    if (universalSection) {
      universalSection.scrollIntoView({
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
        block: 'center'
      });
    }
  }

  function obtenerArchivosActuales() {
    var fileInput = byId('file');
    var universalInput = byId('universalFile');
    if (fileInput && fileInput.files && fileInput.files.length) {
      return Array.prototype.slice.call(fileInput.files);
    }
    if (universalInput && universalInput.files && universalInput.files.length) {
      return Array.prototype.slice.call(universalInput.files);
    }
    if (ultimoArchivoCompartible) {
      return [ultimoArchivoCompartible];
    }
    return [];
  }

  window.fcFeedbackAccion = function (nombreHerramienta, categoria, mensajePersonalizado) {
    var st = byId('st');
    var panel = byId('actionsPanel');
    if (!st) return;

    var archivos = obtenerArchivosActuales();
    var catTitulo = categoria && categoria.n ? categoria.n : 'General';
    var tituloAccion = nombreHerramienta || 'Herramienta';

    st.className = 'status show';
    st.innerHTML = '';

    var strong = document.createElement('strong');
    strong.textContent = tituloAccion + ' · ' + catTitulo;
    st.appendChild(strong);

    var desc = document.createElement('p');
    desc.style.margin = '6px 0 10px';
    if (mensajePersonalizado) {
      desc.textContent = mensajePersonalizado;
    } else if (archivos.length > 0) {
      var nombres = archivos.map(function (f) { return f.name; }).join(', ');
      desc.textContent = 'Archivo listo (' + nombres + '). Puedes convertirlo o procesarlo desde el Convertidor.';
    } else {
      desc.textContent = 'Selecciona o arrastra un archivo compatible para usar "' + tituloAccion + '" o abre el Convertidor.';
    }
    st.appendChild(desc);

    var row = document.createElement('div');
    row.className = 'result-actions';

    var btnElegir = document.createElement('button');
    btnElegir.type = 'button';
    btnElegir.className = 'pill';
    btnElegir.textContent = archivos.length > 0 ? 'Cambiar archivo' : 'Elegir archivo';
    btnElegir.addEventListener('click', function () {
      playFeedbackTone(540, 0.09);
      var fInput = byId('file');
      if (fInput) fInput.click();
    });

    var btnConvertidor = document.createElement('button');
    btnConvertidor.type = 'button';
    btnConvertidor.className = 'pill';
    btnConvertidor.textContent = 'Abrir Convertidor';
    btnConvertidor.addEventListener('click', function () {
      playFeedbackTone(660, 0.1);
      abrirConvertidorCentrado();
    });

    row.appendChild(btnElegir);
    row.appendChild(btnConvertidor);
    st.appendChild(row);

    playFeedbackTone(480, 0.09);

    if (panel) {
      panel.scrollIntoView({
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
        block: 'center'
      });
    }
  };

  function cargarArchivoExterno(file) {
    if (!file) return;
    ultimoArchivoCompartible = file;

    if (typeof window.setFiles === 'function') {
      window.setFiles([file]);
      abrirConvertidorCentrado();
      return;
    }

    var universalInput = byId('universalFile');
    if (universalInput && typeof DataTransfer !== 'undefined') {
      try {
        var dt = new DataTransfer();
        dt.items.add(file);
        universalInput.files = dt.files;
        universalInput.dispatchEvent(new Event('change', { bubbles: true }));
        abrirConvertidorCentrado();
        return;
      } catch (err) {
        console.warn('No se pudo asignar el archivo al selector universal:', err);
      }
    }

    var fileInput = byId('file');
    if (fileInput && typeof DataTransfer !== 'undefined') {
      try {
        var dtMain = new DataTransfer();
        dtMain.items.add(file);
        fileInput.files = dtMain.files;
        fileInput.dispatchEvent(new Event('change', { bubbles: true }));
      } catch (err2) {
        console.warn('No se pudo asignar el archivo al selector principal:', err2);
      }
    }
  }

  window.fcPrepararCompartir = function (blobOrFile, nombreArchivo, mimeType) {
    var shareBar = byId('shareBar');
    var btnNative = byId('btnShareNative');
    var btnWA = byId('btnShareWhatsApp');
    var btnGmail = byId('btnShareGmail');
    if (!shareBar || !blobOrFile) return;

    var nombre = nombreArchivo || (blobOrFile && blobOrFile.name) || 'archivo_convertido';
    var tipo = mimeType || (blobOrFile && blobOrFile.type) || 'application/octet-stream';
    var fileObj = blobOrFile instanceof File
      ? blobOrFile
      : new File([blobOrFile], nombre, { type: tipo });

    ultimoArchivoCompartible = fileObj;
    shareBar.hidden = false;

    var texto = encodeURIComponent('Te comparto "' + nombre + '" convertido con FormatoCircle.');
    var asunto = encodeURIComponent('Archivo convertido: ' + nombre);

    if (btnWA) {
      btnWA.href = 'https://api.whatsapp.com/send?text=' + texto;
    }
    if (btnGmail) {
      btnGmail.href = 'https://mail.google.com/mail/?view=cm&fs=1&su=' + asunto + '&body=' + texto;
    }
    if (btnNative) {
      btnNative.onclick = async function () {
        if (navigator.canShare && navigator.canShare({ files: [fileObj] })) {
          try {
            await navigator.share({
              title: nombre,
              text: 'Compartido desde FormatoCircle',
              files: [fileObj]
            });
            return;
          } catch (e) {
            if (e && e.name === 'AbortError') return;
          }
        }

        if (navigator.share) {
          try {
            await navigator.share({
              title: nombre,
              text: 'Archivo "' + nombre + '" generado en FormatoCircle.'
            });
            return;
          } catch (e2) {
            if (e2 && e2.name === 'AbortError') return;
          }
        }

        triggerBlobDownload(fileObj, nombre);
      };
    }
  };

  function registrarAperturaArchivos() {
    if ('launchQueue' in window && typeof window.launchQueue.setConsumer === 'function') {
      window.launchQueue.setConsumer(async function (launchParams) {
        if (!launchParams || !launchParams.files || !launchParams.files.length) return;
        try {
          var filesArr = [];
          for (var i = 0; i < launchParams.files.length; i++) {
            filesArr.push(await launchParams.files[i].getFile());
          }
          if (filesArr.length >= 4 && typeof window.fcProcesarLoteRapido === 'function') {
            await window.fcProcesarLoteRapido(filesArr);
          } else {
            cargarArchivoExterno(filesArr[0]);
          }
        } catch (err) {
          console.warn('Error al leer archivo abierto desde el sistema:', err);
        }
      });
    }
  }

  async function leerArchivoCompartidoSW() {
    if (!location.search.includes('shared=1') || !('caches' in window)) return;
    try {
      var tempCache = await caches.open('fc-shared-temp');
      var res = await tempCache.match('/__shared_file__');
      if (!res) return;
      var blob = await res.blob();
      var rawName = res.headers.get('X-File-Name');
      var fileName = rawName ? decodeURIComponent(rawName) : 'archivo_compartido';
      var file = new File([blob], fileName, { type: blob.type || 'application/octet-stream' });
      await tempCache.delete('/__shared_file__');
      history.replaceState(null, '', location.pathname || './index.html');
      cargarArchivoExterno(file);
    } catch (err) {
      console.warn('No se pudo recuperar el archivo compartido:', err);
    }
  }

  function conectarFeedbackAcciones() {
    var actsEl = byId('acts');
    if (!actsEl) return;
    actsEl.addEventListener('click', function (ev) {
      var btn = ev.target && ev.target.closest ? ev.target.closest('button, .act') : null;
      if (!btn) return;
      var accionTexto = (btn.textContent || '').trim();
      var ptEl = byId('pt');
      var catNombre = ptEl ? (ptEl.textContent || '').trim() : '';
      var catObj = Array.isArray(window.CATS)
        ? window.CATS.find(function (c) { return c.n === catNombre; }) || null
        : null;

      setTimeout(function () {
        var st = byId('st');
        var actual = st ? (st.textContent || '').toLowerCase() : '';
        if (!actual || actual.indexOf('no está disponible') !== -1 || actual.indexOf('no disponible') !== -1) {
          window.fcFeedbackAccion(accionTexto, catObj);
        }
      }, 60);
    });
  }

  function start() {
    if (typeof window.build === 'function') window.build();
    var actsEl = byId('acts');
    if (actsEl) actsEl.hidden = true;

    conectarFeedbackAcciones();
    registrarAperturaArchivos();
    leerArchivoCompartidoSW();

    if (
      'serviceWorker' in navigator &&
      (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')
    ) {
      navigator.serviceWorker.register('./sw.js').catch(function (e) {
        console.warn('Service Worker:', e);
      });
    }

    var handlers = typeof window.H === 'object' && window.H ? window.H : {};
    var totalHerramientas = Object.keys(handlers).length;
    console.info('FormatoCircle listo. Herramientas cargadas:', totalHerramientas);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
