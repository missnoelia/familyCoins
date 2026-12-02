/* FamilyCoins · tema día/noche automático.
 *
 * Oscuro de 20:00 a 05:59 y claro de 06:00 a 19:59, hora local del navegador.
 * Se aplica antes de pintar para evitar parpadeos y se recalcula solo cuando
 * cambia la hora o se vuelve a la pestaña.
 */

(function () {
  'use strict';

  var DARK_FROM_HOUR = 20;
  var DARK_UNTIL_HOUR = 6;

  var COLORS = {
    dark: '#18251f',
    light: '#f6f7ef'
  };

  function isNight(date) {
    var hour = (date || new Date()).getHours();
    return hour >= DARK_FROM_HOUR || hour < DARK_UNTIL_HOUR;
  }

  function applyTheme() {
    var root = document.documentElement;
    var dark = isNight();

    root.dataset.theme = dark ? 'dark' : 'light';
    root.style.colorScheme = dark ? 'dark' : 'light';

    if (document.body) {
      document.body.classList.toggle('dark', dark);
    }

    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', dark ? COLORS.dark : COLORS.light);
    }

    try {
      root.dispatchEvent(new CustomEvent('themechange', { detail: { dark: dark } }));
    } catch (error) {
      /* Navegadores antiguos sin CustomEvent. */
    }
  }

  // Primera aplicación: en cuanto el <head> ejecuta el script.
  applyTheme();

  // El <body> aún no existe cuando el script va en el <head>.
  if (!document.body) {
    var observer = new MutationObserver(function () {
      if (document.body) {
        observer.disconnect();
        applyTheme();
      }
    });

    observer.observe(document.documentElement, { childList: true });
  }

  document.addEventListener('DOMContentLoaded', applyTheme, { once: true });
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) applyTheme();
  });

  // Revisión periódica por si la pestaña queda abierta y cambia la hora.
  window.setInterval(applyTheme, 60 * 1000);
})();
