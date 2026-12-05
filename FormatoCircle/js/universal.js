/* Ventana de trabajo independiente para seleccionar, convertir, descargar e imprimir. */
(function () {
  'use strict';

  var modal = null;
  var activeAction = '';
  var chosen = [];

  var universalMap = {
    pdf: ['PDF a TXT', 'PDF a imágenes', 'PDF a Word', 'PDF a Excel', 'Comprimir PDF'],
    docx: ['Word a PDF', 'Word a TXT', 'Word a HTML'],
    xlsx: ['Excel a PDF', 'Excel a CSV', 'Excel a JSON', 'Excel a HTML'],
    xls: ['Excel a PDF', 'Excel a CSV', 'Excel a JSON', 'Excel a HTML'],
    csv: ['CSV a Excel'],
    jpg: ['JPG a PNG', 'Imagen a PDF'],
    jpeg: ['JPG a PNG', 'Imagen a PDF'],
    png: ['PNG a JPG', 'Imagen a PDF'],
    webp: ['WEBP a JPG', 'Imagen a PDF'],
    bmp: ['BMP a JPG', 'Imagen a PDF']
  };

  var outputTypes = {
    'PDF a TXT': 'TXT',
    'PDF a imágenes': 'PNG',
    'PDF a Word': 'DOCX',
    'PDF a Excel': 'XLSX',
    'Word a PDF': 'PDF',
    'Word a TXT': 'TXT',
    'Word a HTML': 'HTML',
    'Excel a PDF': 'PDF',
    'Excel a CSV': 'CSV',
    'Excel a JSON': 'JSON',
    'Excel a HTML': 'HTML',
    'CSV a Excel': 'XLSX',
    'Comprimir PDF': 'PDF optimizado',
    'JPG a PNG': 'PNG',
    'PNG a JPG': 'JPG',
    'BMP a JPG': 'JPG',
    'WEBP a JPG': 'JPG',
    'Imagen a PDF': 'PDF'
  };

  var serverActionTargets = {
    'PDF a TXT': { pdf: 'txt' }, 'PDF a Word': { pdf: 'docx' },
    'PDF a JPG': { pdf: 'jpg' }, 'PDF a PNG': { pdf: 'png' },
    'Comprimir PDF': { pdf: 'pdf' }, 'Word a PDF': { doc: 'pdf', docx: 'pdf', odt: 'pdf', rtf: 'pdf' },
    'Word a TXT': { docx: 'txt', odt: 'txt', rtf: 'txt' },
    'Excel a PDF': { xls: 'pdf', xlsx: 'pdf', ods: 'pdf', csv: 'pdf' },
    'Excel a CSV': { xls: 'csv', xlsx: 'csv', ods: 'csv' },
    'Excel a HTML': { xls: 'html', xlsx: 'html', ods: 'html' },
    'CSV a Excel': { csv: 'xlsx' }, 'JPG a PNG': { jpg: 'png', jpeg: 'png' },
    'PNG a JPG': { png: 'jpg' }, 'WEBP a JPG': { webp: 'jpg' },
    'BMP a JPG': { bmp: 'jpg' }, 'Imagen a PDF': { jpg: 'pdf', jpeg: 'pdf', png: 'pdf', webp: 'pdf', bmp: 'pdf' }
  };

  function serverTarget(action, file) {
    var ext = getExt(file);
    var rule = serverActionTargets[action];
    return rule && rule[ext] ? rule[ext] : '';
  }

  function getHandlers() {
    return typeof window.H === 'object' && window.H ? window.H : {};
  }

  function getExt(file) {
    if (!file || !file.name) return '';
    if (typeof window.fcGetExtension === 'function') {
      return window.fcGetExtension(file);
    }
    var parts = file.name.split('.');
    return parts.length > 1 ? parts.pop().toLowerCase() : '';
  }

  function ensure() {
    if (modal) return;
    modal = document.createElement('section');
    modal.id = 'converterModal';
    modal.className = 'converter-modal';
    modal.hidden = true;
    modal.innerHTML =
      '<div class="converter-window" role="dialog" aria-modal="true" aria-labelledby="converterTitle">' +
        '<div class="converter-top">' +
          '<div>' +
            '<small>FORMATO CIRCLE · ÁREA DE TRABAJO</small>' +
            '<h2 id="converterTitle">Convertidor</h2>' +
            '<p id="converterDesc">Selecciona un archivo para comenzar.</p>' +
          '</div>' +
          '<button type="button" class="pill" id="modalClose">Cerrar ✕</button>' +
        '</div>' +
        '<div class="converter-grid">' +
          '<div class="converter-source">' +
            '<div class="step">01 · ARCHIVO DE ORIGEN</div>' +
            '<label class="upload-zone" id="modalDropZone" for="modalFiles">' +
              '<span class="upload-icon">＋</span>' +
              '<b>Agregar archivo(s)</b>' +
              '<small>Selecciona desde tu dispositivo o arrástralos aquí</small>' +
              '<input id="modalFiles" type="file" multiple>' +
            '</label>' +
            '<div id="fileSummary" class="file-summary">Todavía no has agregado archivos.</div>' +
            '<div class="step">02 · FORMATO DE SALIDA</div>' +
            '<select id="modalFormat" class="format-select"></select>' +
            '<p class="format-note" id="formatNote">Elige una conversión compatible.</p>' +
            '<button type="button" class="primary" id="modalConvert" disabled>Convertir ahora</button>' +
          '</div>' +
          '<div class="converter-output">' +
            '<div class="step">03 · RESULTADOS</div>' +
            '<div id="modalStatus" class="modal-status">Tus archivos convertidos aparecerán aquí.</div>' +
            '<div id="modalResults" class="modal-results"></div>' +
          '</div>' +
        '</div>' +
        '<div class="converter-foot">Procesamiento local en el navegador cuando la herramienta lo permite. Para archivos grandes, utiliza un equipo con memoria suficiente.</div>' +
      '</div>';

    document.body.appendChild(modal);

    var dropZone = modal.querySelector('#modalDropZone');
    modal.querySelector('#modalClose').addEventListener('click', close);
    modal.addEventListener('click', function (e) {
      if (e.target === modal) close();
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && modal && !modal.hidden) {
        close();
      }
    });

    modal.querySelector('#modalFiles').addEventListener('change', function (e) {
      chosen = Array.from(e.target.files || []);
      renderFiles();
    });

    if (dropZone) {
      ['dragenter', 'dragover'].forEach(function (ev) {
        dropZone.addEventListener(ev, function (e) {
          e.preventDefault();
          dropZone.classList.add('over');
        });
      });
      ['dragleave', 'drop'].forEach(function (ev) {
        dropZone.addEventListener(ev, function (e) {
          e.preventDefault();
          dropZone.classList.remove('over');
        });
      });
      dropZone.addEventListener('drop', function (e) {
        if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) {
          chosen = Array.from(e.dataTransfer.files);
          renderFiles();
        }
      });
    }

    modal.querySelector('#modalFormat').addEventListener('change', updateReady);
    modal.querySelector('#modalConvert').addEventListener('click', convert);
  }

  function open(action, files, universal) {
    ensure();
    activeAction = action || '';
    chosen = Array.from(files || []);
    modal.hidden = false;
    document.body.classList.add('modal-open');

    modal.querySelector('#converterTitle').textContent = universal
      ? 'Convertidor universal'
      : (action || 'Convertidor');
    modal.querySelector('#converterDesc').textContent = universal
      ? 'Elige un archivo y FormatoCircle mostrará los formatos compatibles.'
      : 'Agrega el archivo que deseas procesar y revisa el formato de salida.';

    modal.querySelector('#modalFiles').value = '';
    modal.querySelector('#modalResults').innerHTML = '';
    modal.querySelector('#modalStatus').textContent = 'Tus archivos convertidos aparecerán aquí.';
    modal.dataset.universal = universal ? '1' : '0';

    fillFormats();
    renderFiles();
    modal.querySelector('#modalFormat').focus();
  }

  function close() {
    if (!modal) return;
    modal.hidden = true;
    document.body.classList.remove('modal-open');
  }

  function fillFormats() {
    var sel = modal.querySelector('#modalFormat');
    var handlers = getHandlers();
    sel.innerHTML = '';
    var options = [];

    if (modal.dataset.universal === '1') {
      if (chosen.length) {
        var ext = getExt(chosen[0]);
        options = (universalMap[ext] || []).filter(function (n) {
          return typeof handlers[n] === 'function' || !!serverTarget(n, chosen[0]);
        });
      }
    } else if (activeAction && chosen.length && (typeof handlers[activeAction] === 'function' || !!serverTarget(activeAction, chosen[0]))) {
      options = [activeAction];
    }

    sel.add(new Option(options.length ? 'Selecciona formato de salida' : 'Agrega un archivo compatible', ''));
    options.forEach(function (n) {
      sel.add(new Option((outputTypes[n] || n) + ' · ' + n, n));
    });
    if (!options.length) {
      sel.add(new Option('No hay conversiones disponibles para este archivo', ''));
    }

    modal.querySelector('#formatNote').textContent = options.length
      ? 'Se usarán motores locales o el servidor de conversiones, según corresponda.'
      : 'Prueba con PDF, DOCX, XLSX, XLS, CSV, JPG, PNG, WEBP o BMP.';
    updateReady();
  }

  function renderFiles() {
    var summary = modal.querySelector('#fileSummary');
    summary.innerHTML = '';
    if (!chosen.length) {
      summary.textContent = 'Todavía no has agregado archivos.';
      fillFormats();
      return;
    }
    chosen.forEach(function (f) {
      var d = document.createElement('div');
      d.className = 'file-chip';
      d.textContent = '📎 ' + f.name + ' · ' + (f.size / 1024 / 1024).toFixed(2) + ' MB';
      summary.appendChild(d);
    });
    if (modal.dataset.universal === '1') {
      fillFormats();
    } else {
      updateReady();
    }
  }

  function updateReady() {
    modal.querySelector('#modalConvert').disabled =
      !chosen.length || !modal.querySelector('#modalFormat').value;
  }

  function fallbackDownload(blob, filename) {
    if (typeof window.dl === 'function') {
      window.dl(blob, filename);
      return;
    }
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  }

  async function convert() {
    var action = modal.querySelector('#modalFormat').value;
    var handlers = getHandlers();
    if (!action || typeof handlers[action] !== 'function' || !chosen.length) return;

    var btn = modal.querySelector('#modalConvert');
    var status = modal.querySelector('#modalStatus');
    var results = modal.querySelector('#modalResults');

    btn.disabled = true;
    results.innerHTML = '';
    status.textContent = 'Procesando ' + chosen.length + ' archivo(s)…';

    try {
      var outputs;
      var progress = function (pct, msg) { status.textContent = msg || ('Procesando… ' + (pct || 0) + '%'); };
      if (typeof handlers[action] === 'function') {
        outputs = await handlers[action](chosen, { onProgress: progress });
      } else if (typeof window.fcConvertirEnServidor === 'function') {
        outputs = [];
        for (var i = 0; i < chosen.length; i++) {
          var target = serverTarget(action, chosen[i]);
          if (!target) throw new Error('La combinación ' + action + ' no está disponible para ' + chosen[i].name + '.');
          var result = await window.fcConvertirEnServidor(chosen[i], target, { onProgress: progress });
          outputs.push({ b: result.blob, n: result.fileName });
        }
      } else {
        throw new Error('No hay motor local ni servidor configurado para esta conversión.');
      }

      if (!Array.isArray(outputs) || !outputs.length) {
        throw new Error('No se generaron archivos.');
      }

      status.textContent = 'Conversión terminada. Revisa tus archivos:';

      outputs.forEach(function (o) {
        var card = document.createElement('div');
        card.className = 'output-card';

        var name = document.createElement('b');
        name.textContent = '✓ ' + o.n;

        var meta = document.createElement('small');
        meta.textContent = ((o.b && o.b.size ? o.b.size : 0) / 1024).toFixed(1) +
          ' KB · ' + ((o.b && o.b.type) || 'archivo');

        var actions = document.createElement('div');
        actions.className = 'output-buttons';

        var down = document.createElement('button');
        down.type = 'button';
        down.className = 'primary';
        down.textContent = 'Descargar';
        down.addEventListener('click', function () {
          try {
            fallbackDownload(o.b, o.n);
          } catch (e) {
            status.textContent = 'No se pudo descargar: ' + (e && e.message ? e.message : e);
          }
        });

        var print = document.createElement('button');
        print.type = 'button';
        print.className = 'pill';
        print.textContent = 'Imprimir';
        print.addEventListener('click', function () {
          try {
            if (typeof window.printBlob === 'function') {
              window.printBlob(o.b, o.n);
            } else {
              fallbackDownload(o.b, o.n);
            }
          } catch (e) {
            status.textContent = e && e.message ? e.message : 'No se pudo imprimir.';
          }
        });

        var share = document.createElement('button');
        share.type = 'button';
        share.className = 'pill';
        share.textContent = 'Compartir';
        share.addEventListener('click', async function () {
          var mime = (o.b && o.b.type) || 'application/octet-stream';
          if (typeof window.fcPrepararCompartir === 'function') {
            window.fcPrepararCompartir(o.b, o.n, mime);
          }
          var fileObj = new File([o.b], o.n, { type: mime });
          if (navigator.canShare && navigator.canShare({ files: [fileObj] })) {
            try {
              await navigator.share({
                title: o.n,
                text: 'Compartido desde FormatoCircle',
                files: [fileObj]
              });
              return;
            } catch (err) {
              if (err && err.name === 'AbortError') return;
            }
          }
          fallbackDownload(o.b, o.n);
        });

        actions.append(down, print, share);
        card.append(name, meta, actions);
        results.appendChild(card);
      });
    } catch (e) {
      status.textContent = 'No se pudo convertir: ' + (e && e.message ? e.message : e);
    } finally {
      updateReady();
    }
  }

  window.openUniversal = function () { open('', [], true); };
  window.openConverter = function (action, files) { open(action, files, false); };
})();
