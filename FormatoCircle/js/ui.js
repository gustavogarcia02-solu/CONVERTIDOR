/* Interfaz principal: rueda dinámica, acciones, archivos, sonido, tema e instalación (js/ui.js) */
(function () {
  'use strict';

  var cur = null;
  var files = [];
  var recents = [];
  var audioCtx = null;
  var lastTickAt = 0;

  var $ = function (id) {
    return document.getElementById(id);
  };

  function readStorage(key) {
    try {
      return window.localStorage.getItem(key);
    } catch (e) {
      return null;
    }
  }

  function writeStorage(key, val) {
    try {
      window.localStorage.setItem(key, val);
    } catch (e) {}
  }

  function isSoundOn() {
    if (typeof window.fcIsSoundEnabled === 'function') {
      return window.fcIsSoundEnabled();
    }
    var saved = readStorage('fc_sound_enabled');
    return saved === null ? true : saved === '1';
  }

  function prefersReducedMotion() {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function centerElement(el) {
    if (!el || typeof el.scrollIntoView !== 'function') return;
    try {
      el.scrollIntoView({
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
        block: 'center'
      });
    } catch (e) {}
  }

  function playTone(baseFreq, durationMs, type, volume) {
    if (!isSoundOn()) return;
    try {
      var nowMs = Date.now();
      if (nowMs - lastTickAt < 55) return;
      lastTickAt = nowMs;

      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;

      if (!audioCtx) {
        audioCtx = new Ctx();
      }
      if (audioCtx.state === 'suspended') {
        audioCtx.resume().catch(function () {});
      }

      var now = audioCtx.currentTime;
      var dur = (durationMs || 55) / 1000;
      var freq = baseFreq || 523.25;
      var peak = Math.min(Math.max(volume || 0.055, 0.005), 0.12);

      var osc = audioCtx.createOscillator();
      var gain = audioCtx.createGain();

      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.18, now + dur * 0.45);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.92, now + dur);

      gain.gain.setValueAtTime(0.0008, now);
      gain.gain.linearRampToValueAtTime(peak, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0006, now + dur);

      osc.connect(gain);
      gain.connect(audioCtx.destination);

      osc.start(now);
      osc.stop(now + dur + 0.015);
    } catch (e) {}
  }

  function pulseRing() {
    var ring = $('ring');
    if (!ring || prefersReducedMotion()) return;
    ring.classList.remove('pulse-wave');
    void ring.offsetWidth;
    ring.classList.add('pulse-wave');
  }

  function applyDynamicColor(hexColor) {
    var color = hexColor || '#2f6fde';
    try {
      document.documentElement.style.setProperty('--active-accent', color);
      var metaTheme = document.querySelector('meta[name="theme-color"]');
      if (metaTheme) {
        metaTheme.setAttribute('content', color);
      }
    } catch (e) {}
  }

  function arc(index, total) {
    var count = Math.max(Number(total) || 1, 1);
    var step = 360 / count;
    var pad = count > 6 ? 1.1 : 1.5;
    var a0 = (-90 + index * step + pad) * Math.PI / 180;
    var a1 = (-90 + (index + 1) * step - pad) * Math.PI / 180;
    var R = 174;
    var r = 88;
    var cx = 180;
    var cy = 180;
    var p = function (rad, a) {
      return (cx + rad * Math.cos(a)).toFixed(1) + ' ' + (cy + rad * Math.sin(a)).toFixed(1);
    };
    return 'M' + p(R, a0) + ' A' + R + ' ' + R + ' 0 0 1 ' + p(R, a1) +
      ' L' + p(r, a1) + ' A' + r + ' ' + r + ' 0 0 0 ' + p(r, a0) + 'Z';
  }

  function escapeXml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function syncThemeLabel() {
    var btn = $('theme');
    if (!btn) return;
    var isDark = document.documentElement.dataset.theme === 'dark' ||
      (!document.documentElement.dataset.theme &&
        window.matchMedia &&
        window.matchMedia('(prefers-color-scheme: dark)').matches);
    btn.textContent = isDark ? '☀️' : '🌙';
    btn.setAttribute('aria-label', isDark ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro');
    btn.setAttribute('title', isDark ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro');
  }

  function syncConverterInputs(list) {
    if (typeof window.fcSyncUniversalFiles === 'function') {
      window.fcSyncUniversalFiles(list);
    }
    var inputs = [$('universalFile'), $('modalFile')];
    document.querySelectorAll('.converter-modal input[type="file"], #universal input[type="file"]').forEach(function (el) {
      if (inputs.indexOf(el) === -1) inputs.push(el);
    });
    if (typeof DataTransfer === 'undefined') return;
    inputs.forEach(function (inp) {
      if (!inp) return;
      try {
        var dt = new DataTransfer();
        list.forEach(function (item) { dt.items.add(item); });
        inp.files = dt.files;
      } catch (e) {}
    });
  }

  function showToolFeedback(toolName, detailText) {
    var st = $('st');
    var panel = $('actionsPanel');
    if (!st) return;

    var hasFiles = Array.isArray(files) && files.length > 0;
    var catLabel = cur && cur.n ? cur.n : 'General';

    st.className = 'status show';
    st.innerHTML = '';

    var heading = document.createElement('strong');
    heading.textContent = toolName + ' · ' + catLabel;
    st.appendChild(heading);

    var p = document.createElement('p');
    p.style.margin = '6px 0 10px';
    if (detailText) {
      p.textContent = detailText;
    } else if (hasFiles) {
      var names = files.map(function (f) { return f.name; }).join(', ');
      p.textContent = 'Archivo seleccionado (' + names + '). Puedes abrir el Convertidor para procesar o cambiar el formato.';
    } else {
      p.textContent = 'Selecciona un archivo para ejecutar "' + toolName + '" o abre el Convertidor universal.';
    }
    st.appendChild(p);

    var btns = document.createElement('div');
    btns.className = 'result-actions';

    var pickBtn = document.createElement('button');
    pickBtn.type = 'button';
    pickBtn.className = 'pill';
    pickBtn.textContent = hasFiles ? 'Cambiar archivo' : 'Elegir archivo';
    pickBtn.addEventListener('click', function () {
      playTone(587.33, 45, 'triangle', 0.045);
      if ($('file')) $('file').click();
    });

    var convBtn = document.createElement('button');
    convBtn.type = 'button';
    convBtn.className = 'pill';
    convBtn.textContent = 'Abrir Convertidor';
    convBtn.addEventListener('click', function () {
      playTone(659.25, 50, 'triangle', 0.045);
      if (typeof window.openUniversal === 'function') {
        window.openUniversal();
      } else if ($('universal')) {
        $('universal').hidden = false;
        if ($('universalBtn')) $('universalBtn').setAttribute('aria-expanded', 'true');
        centerElement($('universal'));
      }
    });

    btns.appendChild(pickBtn);
    btns.appendChild(convBtn);
    st.appendChild(btns);

    centerElement(panel);
  }

  function build() {
    var ring = $('ring');
    if (!ring || !Array.isArray(window.CATS) || !window.CATS.length) return;

    var total = window.CATS.length;
    var step = 360 / total;
    var scale = [523.25, 587.33, 659.25, 783.99, 880.0, 987.77, 1046.5];

    var h = '';
    window.CATS.forEach(function (c, i) {
      var m = (-90 + i * step + step / 2) * Math.PI / 180;
      var labelR = total > 6 ? 131 : 132;
      var x = 180 + labelR * Math.cos(m);
      var y = 180 + labelR * Math.sin(m);
      var label = String(c.n || '');
      var fontSize = label.length > 14 ? 8.8 : (label.length > 10 ? 9.8 : 11.2);
      var freq = scale[i % scale.length];

      h += '<g class="sec" id="s-' + escapeXml(c.id) + '" tabindex="0" role="button" aria-pressed="false" aria-label="' +
        escapeXml(c.n) + '" data-i="' + i + '" data-freq="' + freq + '">' +
        '<path d="' + arc(i, total) + '" fill="' + escapeXml(c.c || '#2f6fde') + '"/>' +
        '<text x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" text-anchor="middle" dominant-baseline="central" fill="#ffffff" font-weight="700" pointer-events="none">' +
        '<tspan class="em" x="' + x.toFixed(1) + '" dy="-0.55em" font-size="14">' + escapeXml(c.e || '') + '</tspan>' +
        '<tspan x="' + x.toFixed(1) + '" dy="1.25em" font-size="' + fontSize + '">' + escapeXml(label) + '</tspan>' +
        '</text>' +
        '</g>';
    });
    ring.innerHTML = h;

    ring.querySelectorAll('.sec').forEach(function (g) {
      var freq = parseFloat(g.dataset.freq) || 587.33;
      var go = function (ev) {
        var cat = window.CATS[+g.dataset.i];
        if (cat) {
          playTone(freq * 1.12, 70, 'triangle', 0.065);
          pulseRing();
          pick(cat.id);
          if (ev && ev.type === 'keydown' && typeof g.blur === 'function') {
            g.blur();
          }
        }
      };
      g.addEventListener('pointerenter', function () {
        playTone(freq, 36, 'sine', 0.035);
      });
      g.addEventListener('click', go);
      g.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          go(e);
        }
      });
    });

    if (cur) {
      var activeEl = $('s-' + cur.id);
      if (activeEl) {
        activeEl.classList.add('on');
        activeEl.setAttribute('aria-pressed', 'true');
      }
    }
  }

  function closeActions() {
    cur = null;
    applyDynamicColor('#2f6fde');
    if ($('acts')) {
      $('acts').hidden = true;
      $('acts').innerHTML = '';
    }
    if ($('shareBar')) $('shareBar').hidden = true;
    document.querySelectorAll('.sec').forEach(function (g) {
      g.classList.remove('on');
      g.setAttribute('aria-pressed', 'false');
    });
    if ($('pt')) $('pt').textContent = 'Elige una categoría';
    if ($('pd')) $('pd').textContent = 'Toca un sector del círculo o suelta un archivo para ver las herramientas.';
    if ($('st')) {
      $('st').className = 'status';
      $('st').textContent = '';
    }
  }

  function pick(id, forceOpen) {
    if (!Array.isArray(window.CATS)) return;
    var next = window.CATS.find(function (c) { return c.id === id; });
    if (!next) return;
    if (cur && cur.id === id && !forceOpen) {
      playTone(440, 50, 'sine', 0.04);
      closeActions();
      return;
    }
    cur = next;
    applyDynamicColor(cur.c || '#2f6fde');

    document.querySelectorAll('.sec').forEach(function (g) {
      var active = g.id === 's-' + id;
      g.classList.toggle('on', active);
      g.setAttribute('aria-pressed', String(active));
    });

    if ($('pt')) $('pt').textContent = cur.n;
    if ($('pd')) $('pd').textContent = cur.d;
    if ($('st')) {
      $('st').className = 'status';
      $('st').textContent = '';
    }

    var acts = $('acts');
    if (acts) {
      var handlers = typeof window.H === 'object' && window.H ? window.H : {};
      acts.innerHTML = cur.a.map(function (name, i) {
        var ready = !!handlers[name] || name === 'Enlace multimedia' || name === 'Enlace de archivo';
        return '<button type="button" class="act' + (ready ? '' : ' soon') +
          '" style="background:' + escapeXml(cur.c || '#2f6fde') + '" data-i="' + i +
          '" title="' + (ready ? 'Disponible' : 'Selecciona un archivo o abre el Convertidor') + '">' +
          escapeXml(name) + '</button>';
      }).join('');
      acts.hidden = false;
      acts.querySelectorAll('.act').forEach(function (b) {
        b.addEventListener('pointerenter', function () {
          playTone(659.25, 28, 'sine', 0.025);
        });
        b.addEventListener('click', function () {
          playTone(783.99, 60, 'triangle', 0.055);
          run(cur.a[+b.dataset.i]);
        });
      });
    }

    centerElement($('actionsPanel'));
  }

  function setFiles(list) {
    files = Array.from(list || []);
    if (!files.length) return;
    playTone(698.46, 75, 'sine', 0.055);

    syncConverterInputs(files);


    var f = files[0];
    var ext = typeof window.fcGetExtension === 'function'
      ? window.fcGetExtension(f)
      : (f.name.indexOf('.') > -1 ? f.name.split('.').pop().toLowerCase() : '');
    var extMap = typeof window.EXT === 'object' && window.EXT ? window.EXT : {};
    var id = extMap[ext];

    if ($('dropT')) {
      $('dropT').textContent = files.length > 1
        ? files.length + ' archivos'
        : (f.name.length > 22 ? f.name.slice(0, 19) + '…' : f.name);
    }
    if ($('dropS')) $('dropS').textContent = 'Listo para convertir';

    if (id) {
      pick(id, true);
      if ($('pd')) $('pd').textContent = 'Archivo detectado: .' + ext + '. Selecciona una herramienta.';
    } else {
      if ($('pt')) $('pt').textContent = 'Archivo seleccionado';
      if ($('pd')) {
        $('pd').textContent = ext
          ? 'No hay una categoría automática para .' + ext + '. Prueba el Convertidor universal.'
          : 'Archivo sin extensión detectada. Prueba el Convertidor universal.';
      }
      showToolFeedback(f.name, 'Formato .' + (ext || 'desconocido') + ' detectado. Abre el Convertidor para elegir el formato de salida.');
    }
  }

  function addRecent(name) {
    recents.unshift({ t: name, c: cur ? cur.c : '#5b6b7a' });
    recents = recents.slice(0, 6);
    var r = $('rec');
    if (!r) return;
    r.hidden = false;
    r.innerHTML = '<span>Recientes:</span>' + recents.map(function (x) {
      return '<span class="chip" title="' + escapeXml(x.t) + '" style="background:' + escapeXml(x.c) + '">' +
        escapeXml(x.t.slice(0, 3)) + '</span>';
    }).join('');
  }

  async function run(name) {
    if (name === 'Enlace multimedia' || name === 'Enlace de archivo') {
      var rawUrl = window.prompt('Pega el enlace (URL) del archivo o recurso multimedia:');
      if (!rawUrl || !String(rawUrl).trim()) {
        showToolFeedback(name, 'Operación de enlace cancelada.');
        return;
      }
      var cleanUrl = String(rawUrl).trim();
      try {
        var parsed = new URL(cleanUrl);
        addRecent(name);
        showToolFeedback(name, 'Enlace listo: ' + parsed.href + '. Si el servidor permite acceso directo (CORS), puedes abrirlo o procesarlo.');
      } catch (e) {
        showToolFeedback(name, 'El enlace ingresado no tiene un formato URL válido.');
        if ($('st')) $('st').className = 'status show error';
      }
      return;
    }

    if (typeof window.openConverter === 'function') {
      window.openConverter(name, files);
      addRecent(name);
      return;
    }

    if (files.length && typeof window.fcConvertirArchivoReal === 'function' && typeof window.fcDescargarBlob === 'function') {
      try {
        var converted = await window.fcConvertirArchivoReal(files[0]);
        window.fcDescargarBlob(converted.blob, converted.fileName);
        addRecent(name);
        showToolFeedback(name, 'Archivo convertido y descargado: ' + converted.fileName);
        return;
      } catch (err) {
        console.warn('Error al convertir archivo:', err);
      }
    }

    var handlers = typeof window.H === 'object' && window.H ? window.H : {};
    if (!handlers[name]) {
      showToolFeedback(name);
      return;
    }

    if (!files.length && $('file')) {
      $('file').click();
      showToolFeedback(name);
    } else {
      showToolFeedback(name);
    }
  }

  function bindEvents() {
    var drop = $('drop');
    var fileInput = $('file');
    if (drop && fileInput && !drop.dataset.uiBound) {
      drop.dataset.uiBound = '1';
      drop.addEventListener('pointerenter', function () {
        playTone(493.88, 30, 'sine', 0.025);
      });
      drop.addEventListener('click', function () {
        playTone(587.33, 45, 'triangle', 0.045);
        fileInput.click();
      });
      drop.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          playTone(587.33, 45, 'triangle', 0.045);
          fileInput.click();
        }
      });
      ['dragenter', 'dragover'].forEach(function (ev) {
        drop.addEventListener(ev, function (e) {
          e.preventDefault();
          drop.classList.add('over');
        });
      });
      ['dragleave', 'drop'].forEach(function (ev) {
        drop.addEventListener(ev, function (e) {
          e.preventDefault();
          drop.classList.remove('over');
        });
      });
      drop.addEventListener('drop', function (e) {
        if (e.dataTransfer && e.dataTransfer.files) setFiles(e.dataTransfer.files);
      });
      fileInput.addEventListener('change', function (e) {
        setFiles(e.target.files);
        e.target.value = '';
      });
    }

    var savedTheme = readStorage('fc-theme');
    if (savedTheme) {
      document.documentElement.dataset.theme = savedTheme;
    }
    syncThemeLabel();

    var themeBtn = $('theme');
    if (themeBtn && !themeBtn.dataset.uiBound) {
      themeBtn.dataset.uiBound = '1';
      themeBtn.addEventListener('click', function () {
        playTone(659.25, 50, 'sine', 0.045);
        var root = document.documentElement;
        var dark = root.dataset.theme
          ? root.dataset.theme === 'dark'
          : window.matchMedia('(prefers-color-scheme: dark)').matches;
        root.dataset.theme = dark ? 'light' : 'dark';
        writeStorage('fc-theme', root.dataset.theme);
        syncThemeLabel();
      });
    }

    var deferredPrompt = null;
    var installBtn = $('install');
    var pcLink = $('pcInstallerLink');
    var apkLink = $('apkLink');

    async function triggerAppInstall() {
      if (!deferredPrompt) return false;
      deferredPrompt.prompt();
      var choice = await deferredPrompt.userChoice;
      deferredPrompt = null;
      if (installBtn) installBtn.hidden = true;
      if (pcLink && choice && choice.outcome === 'accepted') {
        pcLink.textContent = 'App instalada en PC';
      }
      return true;
    }

    if (!window.__fcInstallBound) {
      window.__fcInstallBound = true;
      window.addEventListener('beforeinstallprompt', function (e) {
        e.preventDefault();
        deferredPrompt = e;
        if (installBtn) installBtn.hidden = false;
      });
    }

    if (installBtn && !installBtn.dataset.uiBound) {
      installBtn.dataset.uiBound = '1';
      installBtn.addEventListener('click', triggerAppInstall);
    }

    if (pcLink && !pcLink.dataset.uiBound) {
      pcLink.dataset.uiBound = '1';
      pcLink.addEventListener('click', async function (e) {
        var href = pcLink.getAttribute('href') || '';
        if (href === '#' || href === '') {
          e.preventDefault();
          var installed = await triggerAppInstall();
          if (!installed) {
            showToolFeedback('Instalar en PC', 'Usa el botón "Instalar app" o el ícono de instalar en la barra del navegador para agregar FormatoCircle en tu PC.');
          }
        }
      });
    }

    if (apkLink && !apkLink.dataset.uiBound) {
      apkLink.dataset.uiBound = '1';
      apkLink.addEventListener('click', function (e) {
        var href = apkLink.getAttribute('href') || '';
        if (href === '#' || href === '') {
          e.preventDefault();
          showToolFeedback('Instalar en Android', 'En Android, abre formatocircle.vercel.app en Chrome y toca "Instalar aplicación" desde el menú (⋮) mientras publicas el .apk.');
        }
      });
    }

    var universalBtn = $('universalBtn');
    var universalPanel = $('universal');
    if (universalBtn && !universalBtn.dataset.uiBound) {
      universalBtn.dataset.uiBound = '1';
      universalBtn.addEventListener('click', function () {
        playTone(587.33, 50, 'triangle', 0.045);
        if (typeof window.openUniversal === 'function') {
          window.openUniversal();
        } else if (universalPanel) {
          var willOpen = universalPanel.hidden;
          universalPanel.hidden = !willOpen;
          universalBtn.setAttribute('aria-expanded', String(willOpen));
          if (willOpen) centerElement(universalPanel);
        }
      });
    }

    var closeUniversal = $('closeUniversal');
    if (closeUniversal && universalPanel && !closeUniversal.dataset.uiBound) {
      closeUniversal.dataset.uiBound = '1';
      closeUniversal.addEventListener('click', function () {
        playTone(440, 45, 'sine', 0.04);
        universalPanel.hidden = true;
        if (universalBtn) universalBtn.setAttribute('aria-expanded', 'false');
      });
    }
  }

  window.build = build;
  window.closeActions = closeActions;
  window.pick = pick;
  window.setFiles = setFiles;
  window.addRecent = addRecent;
  window.run = run;
  window.fcPlayTone = playTone;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () {
      build();
      bindEvents();
    });
  } else {
    build();
    bindEvents();
  }
})();
