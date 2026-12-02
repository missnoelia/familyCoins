/* =========================================================
   FAMILYCOINS - LANDING (animaciones ligeras, sin dependencias)
   ========================================================= */

(() => {
  'use strict';

  const root = document.documentElement;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = selector => document.querySelector(selector);
  const $$ = selector => Array.from(document.querySelectorAll(selector));

  /* Aviso de cookies: se recuerda en localStorage con la clave cookie-note */
  const cookieNote = $('#cookie-note');
  const cookieAccept = $('#cookie-accept');

  if (cookieNote && cookieAccept) {
    cookieAccept.addEventListener('click', () => {
      try {
        localStorage.setItem('cookie-note', '1');
      } catch (error) {
        /* Si el navegador bloquea localStorage, se oculta solo en esta visita. */
      }

      cookieNote.classList.add('is-hiding');
      window.setTimeout(() => {
        root.classList.add('cookie-accepted');
        cookieNote.remove();
      }, 260);
    });
  }

  /* Año del pie de página */
  const year = $('#year');
  if (year) year.textContent = String(new Date().getFullYear());

  /* Cabecera con sombra al hacer scroll */
  const header = $('#site-header');
  const updateHeader = () => {
    if (header) header.classList.toggle('is-scrolled', window.scrollY > 12);
  };
  updateHeader();
  window.addEventListener('scroll', updateHeader, { passive: true });

  /* Menú móvil */
  const toggle = $('#nav-toggle');
  const nav = $('#site-nav');

  const closeNav = () => {
    if (!nav || !toggle) return;
    nav.classList.remove('is-open');
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-label', 'Abrir menú');
  };

  if (toggle && nav) {
    toggle.addEventListener('click', () => {
      const open = !nav.classList.contains('is-open');
      nav.classList.toggle('is-open', open);
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', open ? 'Cerrar menú' : 'Abrir menú');
    });

    $$('#site-nav a').forEach(link => link.addEventListener('click', closeNav));

    document.addEventListener('keydown', event => {
      if (event.key === 'Escape') closeNav();
    });

    window.addEventListener('resize', () => {
      if (window.innerWidth > 900) closeNav();
    });
  }

  /* Entrada de elementos al hacer scroll */
  const reveals = $$('[data-reveal]');
  reveals.forEach(element => {
    if (element.dataset.delay) {
      element.style.setProperty('--delay', `${element.dataset.delay}ms`);
    }
  });

  const showBars = () => {
    const streak = $('.demo-streak');
    if (streak) streak.classList.add('animate');
  };

  if (reduceMotion || !('IntersectionObserver' in window)) {
    reveals.forEach(element => element.classList.add('is-visible'));
    showBars();
  } else {
    const revealObserver = new IntersectionObserver((entries, observer) => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });

    reveals.forEach(element => revealObserver.observe(element));

    const barsObserver = new IntersectionObserver((entries, observer) => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        showBars();
        observer.disconnect();
      });
    }, { threshold: 0.35 });
    if ($('.demo-streak')) barsObserver.observe($('.demo-streak'));
  }

  /* Contadores: HTML muestra el valor final si JS no está disponible */
  const counters = $$('[data-count]');
  const animateCount = element => {
    const target = Number(element.dataset.count);
    if (!Number.isFinite(target)) return;

    const duration = 1100;
    const formatter = new Intl.NumberFormat('es-ES');
    const start = performance.now();

    const tick = now => {
      const progress = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      element.textContent = formatter.format(Math.round(target * eased));
      if (progress < 1) requestAnimationFrame(tick);
    };

    element.textContent = '0';
    requestAnimationFrame(tick);
  };

  if (!reduceMotion && counters.length) {
    if ('IntersectionObserver' in window) {
      const counterObserver = new IntersectionObserver((entries, observer) => {
        entries.forEach(entry => {
          if (!entry.isIntersecting) return;
          animateCount(entry.target);
          observer.unobserve(entry.target);
        });
      }, { threshold: 0.6 });
      counters.forEach(element => counterObserver.observe(element));
    } else {
      counters.forEach(animateCount);
    }
  }

  /* Enlace activo del navbar según la sección visible */
  if (nav && 'IntersectionObserver' in window) {
    const links = new Map(
      $$('#site-nav a')
        .map(link => [link.getAttribute('href').slice(1), link])
        .filter(([id]) => document.getElementById(id))
    );

    const sectionObserver = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        links.forEach(link => link.classList.remove('is-active'));
        const active = links.get(entry.target.id);
        if (active) active.classList.add('is-active');
      });
    }, { rootMargin: '-45% 0px -45% 0px' });

    links.forEach((_, id) => sectionObserver.observe(document.getElementById(id)));
  }

  /* Preguntas: se mantiene abierta solo una a la vez */
  $$('.faq-item').forEach(item => {
    item.addEventListener('toggle', () => {
      if (!item.open) return;
      $$('.faq-item[open]').forEach(other => {
        if (other !== item) other.open = false;
      });
    });
  });

  /* Paralaje sutil del sol dentro del jardín del hero */
  const visual = $('.hero-visual');
  const scene = $('#mock-scene');

  if (!reduceMotion && visual && scene && window.matchMedia('(pointer: fine)').matches) {
    let frame = 0;

    visual.addEventListener('pointermove', event => {
      const rect = visual.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width - 0.5;
      const y = (event.clientY - rect.top) / rect.height - 0.5;

      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        scene.style.setProperty('--px', x.toFixed(3));
        scene.style.setProperty('--py', y.toFixed(3));
      });
    });

    visual.addEventListener('pointerleave', () => {
      scene.style.setProperty('--px', 0);
      scene.style.setProperty('--py', 0);
    });
  }
})();
