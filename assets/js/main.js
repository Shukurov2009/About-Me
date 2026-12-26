/* ==========================================================================
   Fayzulloh Shukurov — Portfolio
   Navigation • Reveal animations • Bot-compatible SITE_DATA rendering
   Contact form • Copy-to-clipboard • Visit analytics
   ========================================================================== */
(function () {
  'use strict';

  var reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  /* ----------------------------------------------------------------------
     1. SITE_DATA — rendered data maintained by the Telegram bot (/api/bot).
        Keep the selectors below in sync with index.html:
        - #certs        → certificate list
        - .fr img       → portrait photo (bot replaces Image/portfolio-rasm.jpg)
        The bot's photo upload replaces Image/portfolio-rasm.jpg and bumps `v`,
        which cache-busts the hero portrait below.
     ---------------------------------------------------------------------- */
  (function renderSiteData() {
    var D = window.SITE_DATA || {};

    var CERT_EN = {
      'Ingliz tili B2': ['English B2', 'National certificate'],
      'Nemis tili': ['German language', 'Course in progress'],
      'Matematika': ['Mathematics', 'Course in progress'],
      'Frontend Junior': ['Frontend Junior', 'Course completion certificate'],
      'Milliy sertifikat': ['National certificate', ''],
      'Kursni tugatib olingan sertifikat': ['Course completion certificate', ''],
      "O'quv kursi, hozir davom etmoqda": ['Course in progress', '']
    };
    var CERT_ICON =
      '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">' +
      '<circle cx="12" cy="9" r="5"/><path d="M8.5 13.2 7 21l5-2.6L17 21l-1.4-7.8"/></svg>';

    function mapCert(value) {
      return Object.prototype.hasOwnProperty.call(CERT_EN, value) ? CERT_EN[value][0] : value;
    }

    var list = document.getElementById('certs');
    if (list && Array.isArray(D.certs) && D.certs.length) {
      var frag = document.createDocumentFragment();
      D.certs.forEach(function (c) {
        if (!c || !c.t) return;
        var li = document.createElement('li');
        li.className = 'cert-item';

        var icon = document.createElement('span');
        icon.className = 'cert-icon';
        icon.setAttribute('aria-hidden', 'true');
        icon.innerHTML = CERT_ICON;

        var text = document.createElement('span');
        text.className = 'cert-text';

        var title = document.createElement('span');
        title.className = 'cert-title';
        title.textContent = mapCert(String(c.t));
        text.appendChild(title);

        var desc = c.d ? mapCert(String(c.d)) : '';
        if (desc) {
          var meta = document.createElement('span');
          meta.className = 'cert-meta';
          meta.textContent = desc;
          text.appendChild(meta);
        }

        li.appendChild(icon);
        li.appendChild(text);
        frag.appendChild(li);
      });
      if (frag.childNodes.length) {
        list.textContent = '';
        list.appendChild(frag);
      }
    }

    if (D.v > 1 && D.photo) {
      var img = document.querySelector('.fr img');
      if (img) img.src = D.photo + '?v=' + D.v;
    }
  })();

  /* ----------------------------------------------------------------------
     2. Editable config (assets/js/config.js)
     ---------------------------------------------------------------------- */
  (function applyConfig() {
    var cfg = (window.PORTFOLIO_CONFIG && window.PORTFOLIO_CONFIG.crm) || {};
    var url = typeof cfg.desktopDemoUrl === 'string' ? cfg.desktopDemoUrl.trim() : '';
    var links = document.querySelectorAll('[data-crm-desktop-link]');
    var pending = document.querySelectorAll('[data-crm-desktop-pending]');

    if (!url) return;
    Array.prototype.forEach.call(links, function (a) {
      a.href = url;
      var label = a.querySelector('[data-crm-desktop-label]');
      if (label && cfg.desktopDemoLabel) label.textContent = cfg.desktopDemoLabel;
      a.hidden = false;
    });
    Array.prototype.forEach.call(pending, function (p) { p.hidden = true; });
  })();

  /* ----------------------------------------------------------------------
     3. Header state + mobile menu
     ---------------------------------------------------------------------- */
  (function navigation() {
    var header = document.querySelector('.site-header');
    if (header) {
      var onScroll = function () { header.classList.toggle('is-scrolled', window.scrollY > 8); };
      onScroll();
      window.addEventListener('scroll', onScroll, { passive: true });
    }

    var toggle = document.querySelector('.menu-toggle');
    var menu = document.getElementById('mobile-menu');
    if (toggle && menu) {
      var setMenu = function (open) {
        toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
        toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
        menu.classList.toggle('is-open', open);
        document.body.classList.toggle('menu-open', open);
      };
      toggle.addEventListener('click', function () {
        setMenu(toggle.getAttribute('aria-expanded') !== 'true');
      });
      menu.addEventListener('click', function (e) {
        if (e.target.closest && e.target.closest('a')) setMenu(false);
      });
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
          setMenu(false);
          toggle.focus();
        }
      });
      document.addEventListener('click', function (e) {
        if (toggle.getAttribute('aria-expanded') === 'true' && !e.target.closest('.site-header')) setMenu(false);
      });
      window.addEventListener('resize', function () {
        if (window.innerWidth > 1080 && toggle.getAttribute('aria-expanded') === 'true') setMenu(false);
      });
    }

    /* Active section highlighting on the homepage */
    var navLinks = Array.prototype.slice.call(
      document.querySelectorAll('.site-header .nav a[href^="#"], .site-header .mobile-nav a[href^="#"]')
    );
    var bySection = {};
    navLinks.forEach(function (a) {
      var id = a.getAttribute('href').slice(1);
      if (id && document.getElementById(id)) {
        (bySection[id] = bySection[id] || []).push(a);
      }
    });
    var ids = Object.keys(bySection);
    if ('IntersectionObserver' in window && ids.length) {
      var navIO = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          navLinks.forEach(function (l) {
            l.classList.remove('is-active');
            l.removeAttribute('aria-current');
          });
          (bySection[entry.target.id] || []).forEach(function (l) {
            l.classList.add('is-active');
            l.setAttribute('aria-current', 'true');
          });
        });
      }, { rootMargin: '-38% 0px -54% 0px', threshold: 0 });
      ids.forEach(function (id) { navIO.observe(document.getElementById(id)); });
    }
  })();

  /* ----------------------------------------------------------------------
     4. Reveal on scroll
     ---------------------------------------------------------------------- */
  (function reveal() {
    var els = Array.prototype.slice.call(document.querySelectorAll('.reveal'));
    if (!els.length) return;
    if (reduceMotion || !('IntersectionObserver' in window)) {
      els.forEach(function (el) { el.classList.add('is-visible'); });
      return;
    }
    var io = new IntersectionObserver(function (entries, obs) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          obs.unobserve(entry.target);
        }
      });
    }, { rootMargin: '0px 0px -6% 0px', threshold: 0.06 });
    els.forEach(function (el) { io.observe(el); });
  })();

  /* ----------------------------------------------------------------------
     5. Service CTA → preselect project type in the inquiry form
     ---------------------------------------------------------------------- */
  (function serviceLinks() {
    var select = document.getElementById('project-type');
    if (!select) return;

    var apply = function (value) {
      if (!value) return;
      for (var i = 0; i < select.options.length; i++) {
        if (select.options[i].value === value) {
          select.selectedIndex = i;
          select.classList.remove('is-flash');
          void select.offsetWidth;
          select.classList.add('is-flash');
          break;
        }
      }
    };

    Array.prototype.forEach.call(document.querySelectorAll('.js-service-cta'), function (btn) {
      btn.addEventListener('click', function () {
        apply(btn.getAttribute('data-service'));
      });
    });

    try {
      var svc = new URLSearchParams(window.location.search).get('service');
      if (svc) apply(svc);
    } catch (e) { /* older browser */ }
  })();

  /* ----------------------------------------------------------------------
     6. Copy email address
     ---------------------------------------------------------------------- */
  (function copyEmail() {
    var buttons = document.querySelectorAll('[data-copy]');
    if (!buttons.length) return;

    Array.prototype.forEach.call(buttons, function (btn) {
      var original = btn.textContent.trim();
      var status = document.getElementById('copy-status');
      var timer = null;

      var finish = function (ok) {
        if (ok) {
          btn.textContent = 'Copied';
          btn.classList.add('is-copied');
          if (status) status.textContent = 'Email address copied to clipboard.';
        } else {
          btn.textContent = 'Select';
          if (status) status.textContent = 'Copying is not available in this browser. Please select the email address manually.';
        }
        window.clearTimeout(timer);
        timer = window.setTimeout(function () {
          btn.textContent = original;
          btn.classList.remove('is-copied');
        }, 2200);
      };

      btn.addEventListener('click', function () {
        var text = btn.getAttribute('data-copy') || '';
        var fallback = function () {
          var ta = document.createElement('textarea');
          ta.value = text;
          ta.setAttribute('readonly', '');
          ta.style.position = 'fixed';
          ta.style.top = '0';
          ta.style.left = '0';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.select();
          var ok = false;
          try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
          document.body.removeChild(ta);
          finish(ok);
        };
        if (navigator.clipboard && window.isSecureContext) {
          navigator.clipboard.writeText(text).then(function () { finish(true); }, fallback);
        } else {
          fallback();
        }
      });
    });
  })();

  /* ----------------------------------------------------------------------
     7. Inquiry form → opens the visitor's email app with a prepared message
     ---------------------------------------------------------------------- */
  (function inquiryForm() {
    var form = document.getElementById('inquiry-form');
    if (!form) return;
    var statusEl = document.getElementById('form-status');
    var EMAIL = 'shukurovfayzullo83@gmail.com';
    var TELEGRAM = 'https://t.me/utkrvc11';

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!form.checkValidity()) {
        form.reportValidity();
        return;
      }

      var nameEl = form.elements['name'];
      var emailEl = form.elements['email'];
      var typeEl = form.elements['project-type'];
      var msgEl = form.elements['message'];
      if (!nameEl || !emailEl || !typeEl || !msgEl) return;

      var name = nameEl.value.trim();
      var email = emailEl.value.trim();
      var typeLabel = typeEl.options[typeEl.selectedIndex]
        ? typeEl.options[typeEl.selectedIndex].textContent.trim()
        : 'Project inquiry';
      var message = msgEl.value.trim();

      var subject = 'Project inquiry — ' + typeLabel + ' — ' + name;
      var body = 'Hi Fayzulloh,\n\n' + message + '\n\n— ' + name +
        '\nEmail: ' + email + '\nProject type: ' + typeLabel + '\n';
      var href = 'mailto:' + EMAIL + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);

      if (statusEl) {
        statusEl.textContent = 'Opening your email app with the message prepared. If nothing opens, email ';
        var mail = document.createElement('a');
        mail.className = 'text-link';
        mail.href = 'mailto:' + EMAIL;
        mail.textContent = EMAIL;
        statusEl.appendChild(mail);
        statusEl.appendChild(document.createTextNode(' or message me on '));
        var tg = document.createElement('a');
        tg.className = 'text-link';
        tg.href = TELEGRAM;
        tg.target = '_blank';
        tg.rel = 'noopener noreferrer';
        tg.textContent = 'Telegram';
        statusEl.appendChild(tg);
        statusEl.appendChild(document.createTextNode('.'));
        statusEl.classList.add('is-visible');
      }

      window.location.href = href;
    });
  })();

  /* ----------------------------------------------------------------------
     8. Visit analytics — kept compatible with the existing /api/track
        endpoint and the "Views" counter in the footer (#vc / #vcw).
     ---------------------------------------------------------------------- */
  (function analytics() {
    if (window.location.protocol === 'file:') return;
    if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') return;

    var id = '';
    try {
      id = localStorage.getItem('vid');
      if (!id) {
        id = Math.random().toString(36).slice(2) + Date.now().toString(36);
        localStorage.setItem('vid', id);
      }
    } catch (e) { /* storage blocked */ }
    if (!id) id = Math.random().toString(36).slice(2) + Date.now().toString(36);

    var src = '';
    try { src = new URLSearchParams(window.location.search).get('ref') || ''; } catch (e) { /* noop */ }

    window.fetch('https://about-me-kohl-theta.vercel.app/api/track', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: id, src: src, ref: document.referrer || '' })
    })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (d && d.total) {
          var vc = document.getElementById('vc');
          var vcw = document.getElementById('vcw');
          if (vc) vc.textContent = d.total;
          if (vcw) vcw.hidden = false;
        }
      })
      .catch(function () { /* analytics must never break the page */ });
  })();
})();
