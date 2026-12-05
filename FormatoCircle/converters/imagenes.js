
/* ==========================================================
   FORMATO CIRCLE - CONVERSOR DE IMÁGENES
   JPG | JPEG | PNG | WEBP | BMP
   Reducción de tamaño y marca de agua
   Requiere: converters/utils.js
   ========================================================== */

(function () {
  'use strict';

  window.H = window.H || {};

  var H = window.H;

  /* ----------------------------------------------------------
     CONFIGURACIÓN Y VALIDACIONES
  ---------------------------------------------------------- */

  var FORMATOS_ADMITIDOS = [
    'jpg',
    'jpeg',
    'png',
    'webp',
    'bmp'
  ];

  var MIME_SALIDA = {
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp'
  };

  function obtenerArchivos(fs) {
    var archivos = Array.from(fs || []);

    if (!archivos.length) {
      throw new Error('Selecciona al menos una imagen.');
    }

    return archivos;
  }

  function obtenerExtension(nombre) {
    var partes = String(nombre || '').toLowerCase().split('.');
    return partes.length > 1 ? partes.pop() : '';
  }

  function validarImagen(file) {
    if (!file || typeof file.arrayBuffer !== 'function') {
      throw new Error('Se encontró un archivo no válido.');
    }

    var extension = obtenerExtension(file.name);
    var tipo = String(file.type || '').toLowerCase();

    if (
      FORMATOS_ADMITIDOS.indexOf(extension) === -1 &&
      FORMATOS_ADMITIDOS.indexOf(tipo.replace('image/', '')) === -1
    ) {
      if (extension === 'heic' || extension === 'heif') {
        throw new Error(
          'El formato HEIC/HEIF necesita una librería especial que todavía no está integrada.'
        );
      }

      if (extension === 'tif' || extension === 'tiff') {
        throw new Error(
          'El formato TIFF todavía no está habilitado en este convertidor.'
        );
      }

      throw new Error(
        'Formato de imagen no compatible: ' + (file.name || 'archivo')
      );
    }
  }

  function comprobarDependencias() {
    if (typeof window.raster !== 'function') {
      throw new Error(
        'No se encontró raster(). Revisa converters/utils.js.'
      );
    }

    if (typeof window.base !== 'function') {
      throw new Error(
        'No se encontró base(). Revisa converters/utils.js.'
      );
    }
  }

  function informar(opts, porcentaje, mensaje) {
    if (opts && typeof opts.onProgress === 'function') {
      opts.onProgress(
        Math.max(0, Math.min(100, Math.round(porcentaje))),
        mensaje
      );
    }
  }

  function comprobarBlob(blob, nombre, mimeEsperado) {
    if (!blob || typeof blob.arrayBuffer !== 'function') {
      throw new Error(
        'No se pudo generar el archivo: ' + nombre
      );
    }

    if (blob.size === 0) {
      throw new Error(
        'El archivo generado está vacío: ' + nombre
      );
    }

    if (
      mimeEsperado &&
      blob.type &&
      blob.type.toLowerCase() !== mimeEsperado.toLowerCase()
    ) {
      throw new Error(
        'El navegador no pudo generar el formato solicitado para ' + nombre
      );
    }

    return blob;
  }

  /* ----------------------------------------------------------
     CONVERSOR GENERAL DE IMÁGENES
  ---------------------------------------------------------- */

  function imageConv(type, extension, quality, max, suffix) {

    return async function (fs, opts) {

      comprobarDependencias();

      var archivos = obtenerArchivos(fs);
      var resultados = [];

      for (var i = 0; i < archivos.length; i++) {

        var archivo = archivos[i];

        validarImagen(archivo);

        informar(
          opts,
          (i / archivos.length) * 90,
          'Convirtiendo imagen ' + (i + 1) +
          ' de ' + archivos.length + ': ' + archivo.name
        );

        try {

          var resultado = await window.raster(
            archivo,
            type,
            quality,
            max || 0
          );

          var blob = resultado && resultado.blob
            ? resultado.blob
            : resultado;

          var nombre = window.base(archivo) +
            (suffix || '') + '.' + extension;

          comprobarBlob(blob, nombre, type);

          resultados.push({
            b: blob,
            n: nombre
          });

        } catch (error) {

          throw new Error(
            'Error al convertir "' +
            (archivo.name || 'imagen') +
            '": ' + error.message
          );

        }
      }

      informar(opts, 100, 'Conversión terminada correctamente.');

      return resultados;
    };
  }

  /* ----------------------------------------------------------
     CONVERSIONES DE FORMATOS
  ---------------------------------------------------------- */

  H['JPG a PNG'] = imageConv(
    'image/png',
    'png',
    1
  );

  H['PNG a JPG'] = imageConv(
    'image/jpeg',
    'jpg',
    0.92
  );

  H['WEBP a JPG'] = imageConv(
    'image/jpeg',
    'jpg',
    0.92
  );

  H['BMP a JPG'] = imageConv(
    'image/jpeg',
    'jpg',
    0.92
  );

  /* Alias para archivos JPEG */
  H['JPEG a PNG'] = imageConv(
    'image/png',
    'png',
    1
  );

  H['JPG a WEBP'] = imageConv(
    'image/webp',
    'webp',
    0.92
  );

  H['PNG a WEBP'] = imageConv(
    'image/webp',
    'webp',
    0.92
  );

  H['WEBP a PNG'] = imageConv(
    'image/png',
    'png',
    1
  );

  /* ----------------------------------------------------------
     REDUCIR TAMAÑO DE IMAGEN
  ---------------------------------------------------------- */

  H['Reducir tamaño'] = async function (fs, opts) {

    comprobarDependencias();

    var archivos = obtenerArchivos(fs);
    var resultados = [];

    for (var i = 0; i < archivos.length; i++) {

      var archivo = archivos[i];

      validarImagen(archivo);

      informar(
        opts,
        (i / archivos.length) * 90,
        'Comprimiendo imagen ' + (i + 1) +
        ' de ' + archivos.length + '...'
      );

      try {

        var resultado = await window.raster(
          archivo,
          'image/jpeg',
          0.65,
          1600
        );

        var blob = resultado && resultado.blob
          ? resultado.blob
          : resultado;

        var nombre = window.base(archivo) + '-comprimido.jpg';

        comprobarBlob(blob, nombre, 'image/jpeg');

        var porcentaje = archivo.size > 0
          ? Math.round((1 - blob.size / archivo.size) * 100)
          : 0;

        resultados.push({
          b: blob,
          n: nombre,
          original: archivo.size,
          comprimido: blob.size,
          reduccion: porcentaje
        });

      } catch (error) {

        throw new Error(
          'No se pudo comprimir "' +
          archivo.name + '": ' + error.message
        );

      }
    }

    informar(opts, 100, 'Compresión finalizada.');

    return resultados;
  };

  /* ----------------------------------------------------------
     AGREGAR MARCA DE AGUA
  ---------------------------------------------------------- */

  H['Agregar marca de agua'] = async function (fs, opts) {

    comprobarDependencias();

    var archivos = obtenerArchivos(fs);

    var texto = opts && opts.watermarkText
      ? String(opts.watermarkText).trim()
      : '';

    if (!texto) {

      texto = window.prompt(
        'Escribe el texto de la marca de agua:',
        'COPIA'
      );

    }

    if (texto === null || !String(texto).trim()) {
      throw new Error('Operación cancelada: no se indicó la marca de agua.');
    }

    texto = String(texto).trim();

    var resultados = [];

    for (var i = 0; i < archivos.length; i++) {

      var archivo = archivos[i];

      validarImagen(archivo);

      informar(
        opts,
        (i / archivos.length) * 90,
        'Aplicando marca de agua ' +
        (i + 1) + ' de ' + archivos.length + '...'
      );

      try {

        var resultado = await window.raster(
          archivo,
          'image/jpeg',
          0.90,
          0,
          texto
        );

        var blob = resultado && resultado.blob
          ? resultado.blob
          : resultado;

        var nombre = window.base(archivo) + '-marca.jpg';

        comprobarBlob(blob, nombre, 'image/jpeg');

        resultados.push({
          b: blob,
          n: nombre
        });

      } catch (error) {

        throw new Error(
          'Error al aplicar la marca de agua a "' +
          archivo.name + '": ' + error.message
        );

      }
    }

    informar(opts, 100, 'Marca de agua aplicada correctamente.');

    return resultados;
  };

  /* ----------------------------------------------------------
     INFORMACIÓN DEL MÓDULO
  ---------------------------------------------------------- */

  H.imagenes = {
    formatosAdmitidos: FORMATOS_ADMITIDOS.slice(),

    verificar: function (archivo) {
      validarImagen(archivo);
      return true;
    }
  };

})();
