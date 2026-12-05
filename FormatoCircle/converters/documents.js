(function () {
  'use strict';

  var currentFiles = [];

  var DEFAULT_FORMATS = {
    xlsx: [
      { value: 'pdf', label: 'PDF (.pdf)' },
      { value: 'csv', label: 'CSV (.csv)' }
    ],
    xls: [
      { value: 'pdf', label: 'PDF (.pdf)' },
      { value: 'csv', label: 'CSV (.csv)' }
    ],
    csv: [
      { value: 'pdf', label: 'PDF (.pdf)' },
      { value: 'csv', label: 'CSV (.csv)' }
    ],
    docx: [
      { value: 'txt', label: 'Texto plano (.txt)' },
      { value: 'html', label: 'HTML (.html)' },
      { value: 'pdf', label: 'PDF (.pdf)' }
    ],
    doc: [
      { value: 'txt', label: 'Texto plano (.txt)' },
      { value: 'html', label: 'HTML (.html)' },
      { value: 'pdf', label: 'PDF (.pdf)' }
    ],
    pdf: [
      { value: 'txt', label: 'Texto plano (.txt)' },
      { value: 'pdf', label: 'PDF optimizado (.pdf)' }
    ],
    png: [
      { value: 'jpg', label: 'JPG (.jpg)' },
      { value: 'webp', label: 'WEBP (.webp)' },
      { value: 'png', label: 'PNG (.png)' }
    ],
    jpg: [
      { value: 'png', label: 'PNG (.png)' },
      { value: 'webp', label: 'WEBP (.webp)' },
      { value: 'jpg', label: 'JPG (.jpg)' }
    ],
    jpeg: [
      { value: 'png', label: 'PNG (.png)' },
      { value: 'webp', label: 'WEBP (.webp)' },
      { value: 'jpg', label: 'JPG (.jpg)' }
    ],
    webp: [
      { value: 'png', label: 'PNG (.png)' },
      { value: 'jpg', label: 'JPG (.jpg)' },
      { value: 'webp', label: 'WEBP (.webp)' }
    ],
    bmp: [
      { value: 'png', label: 'PNG (.png)' },
      { value: 'jpg', label: 'JPG (.jpg)' },
      { value: 'webp', label: 'WEBP (.webp)' }
    ],
    gif: [
      { value: 'png', label: 'PNG (.png)' },
      { value: 'jpg', label: 'JPG (.jpg)' },
      { value: 'webp', label: 'WEBP (.webp)' }
    ]
  };

  function byId(id) {
    return document.getElementById(id);
  }

  function getExt(file) {
    if (!file || !file.name) return '';
    if (typeof window.fcGetExtension === 'function') {
      return String(window.fcGetExtension(file) || '').toLowerCase();
    }
    var idx = file.name.lastIndexOf('.');
    return idx > -1 ? file.name.slice(idx + 1).trim().toLowerCase() : '';
  }

  function getFormatsForFile(file) {
    var ext = getExt(file);
    var customMap = (typeof window.FC_FORMATS_BY_EXT === 'object' && window.FC_FORMATS_BY_EXT) ? window.FC_FORMATS_BY_EXT : {};
    if (Array.isArray(customMap[ext]) && customMap[ext].length) {
      return customMap[ext];
    }
    if (Array.isArray(DEFAULT_FORMATS[ext]) && DEFAULT_FORMATS[ext].length) {
      return DEFAULT_FORMATS[ext];
    }
    if (file && file.type && file.type.indexOf('image/') === 0) {
      return DEFAULT_FORMATS.png;
    }
    return [
      { value: 'txt', label: 'Texto plano (.txt)' },
      { value: 'pdf', label: 'PDF (.pdf)' }
    ];
  }

  function populateFormats(fileList) {
    var select = byId('targetFormat');
    var btn = byId('convertUniversal');
    var status = byId('universalStatus');
    if (!select || !btn) return;

    select.innerHTML = '';

    if (!fileList || !fileList.length) {
      var optEmpty = document.createElement('option');
      optEmpty.value = '';
      optEmpty.textContent = 'Primero selecciona un archivo';
      select.appendChild(optEmpty);
      btn.disabled = true;
      if (status) status.textContent = 'Formatos disponibles según el tipo de archivo.';
      return;
    }

    var options = getFormatsForFile(fileList[0]);
    options.forEach(function (item) {
      var opt = document.createElement('option');
      opt.value = item.value;
      opt.textContent = item.label;
      select.appendChild(opt);
    });

    if (select.options.length > 0) {
      select.selectedIndex = 0;
    }
    btn.disabled = false;

    var ext = getExt(fileList[0]);
    if (status) {
      status.className = 'status show';
      status.textContent = fileList.length > 1
        ? fileList.length + ' archivos listos (base .' + (ext || 'archivo') + '). Elige formato y convierte.'
        : 'Archivo "' + fileList[0].name + '" listo. Formato seleccionado: ' + select.options[0].textContent + '.';
    }
  }

  function syncFiles(list, preferredTarget) {
    currentFiles = Array.prototype.slice.call(list || []);
    populateFormats(currentFiles);

    var select = byId('targetFormat');
    if (preferredTarget && select) {
      for (var i = 0; i < select.options.length; i++) {
        if (select.options[i].value === preferredTarget) {
          select.selectedIndex = i;
          break;
        }
      }
    }
  }

  async function handleConvertClick() {
    var select = byId('targetFormat');
    var status = byId('universalStatus');
    var btn = byId('convertUniversal');

    if (!currentFiles.length) {
      if (status) {
        status.className = 'status show error';
        status.textContent = 'Selecciona al menos un archivo antes de convertir.';
      }
      return;
    }

    var target = select ? select.value : '';
    if (!target) {
      if (status) {
        status.className = 'status show error';
        status.textContent = 'Elige un formato de salida válido.';
      }
      return;
    }

    if (btn) btn.disabled = true;
    if (status) {
      status.className = 'status show';
      status.textContent = 'Convirtiendo ' + currentFiles.length + ' archivo(s) a ' + target.toUpperCase() + '...';
    }

    var okCount = 0;
    for (var i = 0; i < currentFiles.length; i++) {
      var file = currentFiles[i];
      try {
        if (typeof window.fcConvertirArchivoReal === 'function' && typeof window.fcDescargarBlob === 'function') {
          var res = await window.fcConvertirArchivoReal(file, target);
          window.fcDescargarBlob(res.blob, res.fileName);
          okCount += 1;
        }
      } catch (err) {
        console.warn('Error convirtiendo ' + file.name + ':', err);
      }
    }

    if (btn) btn.disabled = false;
    if (status) {
      status.className = 'status show' + (okCount ? '' : ' error');
      status.textContent = okCount
        ? 'Listo: se convirtieron y descargaron ' + okCount + ' de ' + currentFiles.length + ' archivo(s).'
        : 'No se pudo completar la conversión. Verifica el formato del archivo.';
    }
  }

  function initUniversalControls() {
    var uInput = byId('universalFile');
    var cBtn = byId('convertUniversal');
    if (uInput && !uInput.dataset.uBound) {
      uInput.dataset.uBound = '1';
      uInput.addEventListener('change', function (e) {
        if (!e.target.files || !e.target.files.length) return;
        syncFiles(e.target.files, null);
        if (typeof window.setFiles === 'function') {
          window.setFiles(e.target.files);
        }
      });
    }
    if (cBtn && !cBtn.dataset.uBound) {
      cBtn.dataset.uBound = '1';
      cBtn.addEventListener('click', handleConvertClick);
    }
  }

  window.openUniversal = function () {
    initUniversalControls();
    var sec = byId('universal');
    var toggle = byId('universalBtn');
    if (sec) {
      sec.hidden = false;
      sec.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    if (toggle) toggle.setAttribute('aria-expanded', 'true');
    populateFormats(currentFiles);
  };

  window.openConverter = function (toolName, fileList) {
    initUniversalControls();
    var handler = window.H && window.H[toolName];
    var target = handler && handler.target ? handler.target : null;
    if (fileList && fileList.length) {
      syncFiles(fileList, target);
    }
    window.openUniversal();
  };

  window.fcSyncUniversalFiles = function (fileList) {
    initUniversalControls();
    syncFiles(fileList, null);
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initUniversalControls);
  } else {
    initUniversalControls();
  }
})();
