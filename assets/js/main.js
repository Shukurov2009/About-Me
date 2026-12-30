/* ==========================================================================
   Fayzulloh Shukurov — Portfolio
   Navigation • Reveal animations • Bot-compatible SITE_DATA rendering
   Contact form • Copy-to-clipboard • Visit analytics • UZ / EN / RU i18n
   ========================================================================== */
(function () {
  'use strict';

  var reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  /* Translate a dictionary key when assets/js/i18n.js is available. */
  function tr(key, fallback, vars) {
    if (window.PI18N && typeof window.PI18N.t === 'function') {
      return window.PI18N.t(key, fallback, vars);
    }
    var out = fallback !== undefined ? fallback : key;
    if (vars) {
      out = String(out).replace(/\{(\w+)\}/g, function (m, k) {
        return Object.prototype.hasOwnProperty.call(vars, k) ? vars[k] : m;
      });
    }
    return out;
  }

  /* Small DOM helper — all text goes through textContent (safe for bot input). */
  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function safeHttpUrl(raw) {
    if (typeof raw !== 'string') return '';
    var value = raw.trim();
    if (!value) return '';
    try {
      var u = new URL(value);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
      return u.href;
    } catch (e) {
      return '';
    }
  }

  function safeImageSrc(raw) {
    if (typeof raw !== 'string') return '';
    var value = raw.trim();
    if (!value) return '';
    if (/^\/assets\/img\/projects\/[A-Za-z0-9][A-Za-z0-9._-]*$/.test(value)) return value;
    return safeHttpUrl(value);
  }

  /* ----------------------------------------------------------------------
     1. SITE_DATA — rendered data maintained by the Telegram bot (/api/bot).
        Keep the selectors below in sync with index.html:
        - #certs               → certificate list (translated per language)
        - .projects-grid       → bot-added projects (appended after the 4 built-in cards)
        - [data-project-count] → total number of project cards
        - .fr img              → portrait photo (bot replaces Image/portfolio-rasm.jpg)
        The bot's photo upload replaces Image/portfolio-rasm.jpg and bumps `v`,
        which cache-busts the hero portrait below. Bot-added projects are stored
        in SITE_DATA.projects and are rendered as entered in every language.
     ---------------------------------------------------------------------- */

  /* Certificate labels stored in SITE_DATA (Uzbek) → EN / RU. Unknown values
     (for example certificates added by the bot) are shown exactly as entered. */
  var CERT_LABELS = {
    'Ingliz tili B2': { en: 'English B2', ru: 'Английский B2' },
    'Frontend Junior': { en: 'Frontend Junior', ru: 'Frontend Junior' },
    'Nemis tili': { en: 'German language', ru: 'Немецкий язык' },
    'Matematika': { en: 'Mathematics', ru: 'Математика' },
    'Milliy sertifikat': { en: 'National certificate', ru: 'Национальный сертификат' },
    'Kursni tugatib olingan sertifikat': { en: 'Course completion certificate', ru: 'Сертификат об окончании курса' },
    "O'quv kursi, hozir davom etmoqda": { en: 'Course in progress', ru: 'Курс продолжается' }
  };
  var CERT_ICON =
    '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">' +
    '<circle cx="12" cy="9" r="5"/><path d="M8.5 13.2 7 21l5-2.6L17 21l-1.4-7.8"/></svg>';
  var ICON_LOCK =
    '<svg class="icon" viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
  var ICON_ARROW =
    '<svg class="icon icon--arrow" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7M8 7h9v9"/></svg>';

  var STATUS_META = {
    live: { cls: 'status-pill--live', label: 'Live product' },
    dev: { cls: 'status-pill--dev', label: 'In active development' },
    pilot: { cls: 'status-pill--pilot', label: 'Pilot-ready' },
    demo: { cls: 'status-pill--demo', label: 'Demo' }
  };

  function certLabel(value, lang) {
    var key = String(value == null ? '' : value).trim();
    if (lang !== 'en' && lang !== 'ru') return key;
    if (Object.prototype.hasOwnProperty.call(CERT_LABELS, key)) {
      return CERT_LABELS[key][lang] || key;
    }
    var straight = key.replace(/[\u2018\u2019\u02bb\u02bc`]/g, "'");
    if (Object.prototype.hasOwnProperty.call(CERT_LABELS, straight)) {
      return CERT_LABELS[straight][lang] || key;
    }
    return key;
  }

  function renderCerts(D) {
    var list = document.getElementById('certs');
    if (!list || !Array.isArray(D.certs) || !D.certs.length) return;
    var lang = window.PI18N ? window.PI18N.lang : 'en';
    var frag = document.createDocumentFragment();

    D.certs.forEach(function (c) {
      if (!c || !c.t) return;
      var li = el('li', 'cert-item');

      var icon = el('span', 'cert-icon');
      icon.setAttribute('aria-hidden', 'true');
      icon.innerHTML = CERT_ICON;

      var text = el('span', 'cert-text');
      text.appendChild(el('span', 'cert-title', certLabel(c.t, lang)));

      var desc = c.d ? certLabel(c.d, lang) : '';
      if (desc) text.appendChild(el('span', 'cert-meta', desc));

      li.appendChild(icon);
      li.appendChild(text);
      frag.appendChild(li);
    });

    if (frag.childNodes.length) {
      list.textContent = '';
      list.appendChild(frag);
    }
  }

  /* Placeholder shown when a bot-added project has no screenshot (or it fails to load). */
  function projectPlaceholder(name) {
    var box = el('div', 'project-shot-placeholder');
    box.setAttribute('aria-hidden', 'true');
    var initial = String(name || 'P').trim().charAt(0).toUpperCase() || 'P';
    box.appendChild(el('span', 'project-shot-initial', initial));
    return box;
  }

  function buildProjectMedia(p, name, demoUrl) {
    var media = el(demoUrl ? 'a' : 'div', 'project-media');
    if (demoUrl) {
      media.href = demoUrl;
      media.target = '_blank';
      media.rel = 'noopener noreferrer';
      media.setAttribute('aria-label', tr('Open {name} in a new tab', 'Open {name} in a new tab', { name: name }));
    }

    var bar = el('span', 'browser-bar');
    bar.setAttribute('aria-hidden', 'true');
    var dots = el('span', 'browser-dots');
    dots.innerHTML = '<i></i><i></i><i></i>';
    var url = el('span', 'browser-url');
    url.innerHTML = ICON_LOCK;
    var host = 'project';
    if (demoUrl) {
      try {
        var u = new URL(demoUrl);
        host = u.host + (u.pathname && u.pathname !== '/' ? u.pathname : '');
      } catch (e) { host = 'project'; }
    }
    url.appendChild(document.createTextNode(host));
    bar.appendChild(dots);
    bar.appendChild(url);
    media.appendChild(bar);

    var src = safeImageSrc(p.img);
    if (src) {
      var img = el('img', 'project-shot');
      img.src = src;
      img.alt = tr('Screenshot of {name}', 'Screenshot of {name}', { name: name });
      img.width = 1440;
      img.height = 900;
      img.loading = 'lazy';
      img.decoding = 'async';
      img.addEventListener('error', function () {
        if (img.parentNode) img.parentNode.replaceChild(projectPlaceholder(name), img);
      });
      media.appendChild(img);
    } else {
      media.appendChild(projectPlaceholder(name));
    }
    return media;
  }

  function buildProjectLinks(demoUrl, githubUrl) {
    var items = [];
    if (demoUrl) items.push({ href: demoUrl, label: tr('Live demo', 'Live demo'), primary: true });
    if (githubUrl) items.push({ href: githubUrl, label: 'GitHub', primary: !demoUrl });
    if (!items.length) return null;

    var wrap = el('div', 'project-links');
    items.forEach(function (item) {
      var a = el('a', 'btn ' + (item.primary ? 'btn--primary' : 'btn--ghost'));
      a.href = item.href;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.appendChild(document.createTextNode(item.label + ' '));
      var holder = document.createElement('span');
      holder.innerHTML = ICON_ARROW;
      while (holder.firstChild) a.appendChild(holder.firstChild);
      a.appendChild(el('span', 'sr-only', tr('(opens in a new tab)', '(opens in a new tab)')));
      wrap.appendChild(a);
    });
    return wrap;
  }

  function cleanList(value, max) {
    if (!Array.isArray(value)) return [];
    return value
      .map(function (item) { return String(item == null ? '' : item).trim(); })
      .filter(Boolean)
      .slice(0, max);
  }

  function buildProjectCard(p, index) {
    var name = String(p.name == null ? '' : p.name).trim();
    if (!name) return null;

    var cat = String(p.cat == null ? '' : p.cat).trim();
    var problem = String(p.problem == null ? '' : p.problem).trim();
    var solution = String(p.solution == null ? '' : p.solution).trim();
    var demoUrl = safeHttpUrl(p.demo);
    var githubUrl = safeHttpUrl(p.github);
    var statusKey = String(p.status == null ? '' : p.status).trim().toLowerCase();
    var meta = STATUS_META[statusKey] || STATUS_META.demo;

    var safeId = String(p.id == null ? '' : p.id).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
    var baseId = 'project-' + (safeId || ('bot-' + index));
    var titleId = baseId + '-title';

    var card = el('article', 'project-card reveal is-visible');
    card.setAttribute('data-bot-project', 'true');
    card.id = baseId;
    card.setAttribute('aria-labelledby', titleId);

    card.appendChild(buildProjectMedia(p, name, demoUrl));

    var body = el('div', 'project-body');

    var top = el('div', 'project-top');
    if (cat) top.appendChild(el('span', 'project-cat', cat));
    top.appendChild(el('span', 'status-pill ' + meta.cls, tr(meta.label, meta.label)));
    body.appendChild(top);

    var h3 = el('h3', 'project-title', name);
    h3.id = titleId;
    body.appendChild(h3);

    if (problem || solution) {
      var blocks = el('div', 'project-blocks');
      if (problem) {
        var b1 = el('div', 'project-block');
        b1.appendChild(el('span', 'block-label', tr('Problem', 'Problem')));
        b1.appendChild(el('p', 'block-text', problem));
        blocks.appendChild(b1);
      }
      if (solution) {
        var b2 = el('div', 'project-block');
        b2.appendChild(el('span', 'block-label', tr('Solution', 'Solution')));
        b2.appendChild(el('p', 'block-text block-text--solution', solution));
        blocks.appendChild(b2);
      }
      body.appendChild(blocks);
    }

    var features = cleanList(p.features, 12);
    if (features.length) {
      var fwrap = el('div', 'project-features');
      fwrap.appendChild(el('p', 'features-label', tr('Key features', 'Key features')));
      var ul = el('ul', 'feature-list');
      features.forEach(function (f) { ul.appendChild(el('li', '', f)); });
      fwrap.appendChild(ul);
      body.appendChild(fwrap);
    }

    var tech = cleanList(p.tech, 18);
    var links = buildProjectLinks(demoUrl, githubUrl);
    if (tech.length || links) {
      var foot = el('div', 'project-foot');
      if (tech.length) {
        var techWrap = el('div', 'project-tech');
        techWrap.appendChild(el('p', 'features-label', tr('Technologies used', 'Technologies used')));
        var chips = el('div', 'chip-row');
        tech.forEach(function (t) { chips.appendChild(el('span', 'chip', t)); });
        techWrap.appendChild(chips);
        foot.appendChild(techWrap);
      }
      if (links) foot.appendChild(links);
      body.appendChild(foot);
    }

    card.appendChild(body);
    return card;
  }

  function updateProjectCount() {
    var grid = document.querySelector('#projects .projects-grid');
    if (!grid) return;
    var count = grid.querySelectorAll('.project-card').length;
    Array.prototype.forEach.call(document.querySelectorAll('[data-project-count]'), function (node) {
      node.textContent = String(count);
    });
  }

  function renderBotProjects(D) {
    var grid = document.querySelector('#projects .projects-grid');
    if (!grid) return;

    /* Remove previously rendered bot cards so repeated language switches never duplicate them. */
    Array.prototype.forEach.call(grid.querySelectorAll('[data-bot-project]'), function (node) {
      if (node.parentNode) node.parentNode.removeChild(node);
    });

    if (Array.isArray(D.projects)) {
      var frag = document.createDocumentFragment();
      D.projects.forEach(function (p, i) {
        if (!p || typeof p !== 'object') return;
        var card = buildProjectCard(p, i);
        if (card) frag.appendChild(card);
      });
      if (frag.childNodes.length) grid.appendChild(frag);
    }
    updateProjectCount();
  }

  function renderSiteData() {
    var D = window.SITE_DATA || {};
    renderCerts(D);
    renderBotProjects(D);
    if (D.v > 1 && D.photo) {
      var img = document.querySelector('.fr img');
      if (img) {
        var next = D.photo + '?v=' + D.v;
        if (img.getAttribute('src') !== next) img.src = next;
      }
    }
  }

  renderSiteData();
  document.addEventListener('pi18n:change', renderSiteData);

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
      if (label && cfg.desktopDemoLabel) {
        var raw = String(cfg.desktopDemoLabel);
        label.textContent = tr(raw, raw);
      }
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
      var syncMenuLabel = function () {
        var open = toggle.getAttribute('aria-expanded') === 'true';
        toggle.setAttribute('aria-label', open ? tr('Close menu', 'Close menu') : tr('Open menu', 'Open menu'));
      };
      var setMenu = function (open) {
        toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
        syncMenuLabel();
        menu.classList.toggle('is-open', open);
        document.body.classList.toggle('menu-open', open);
      };
      syncMenuLabel();
      document.addEventListener('pi18n:change', syncMenuLabel);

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
      var status = document.getElementById('copy-status');
      var timer = null;

      var reset = function () {
        window.clearTimeout(timer);
        timer = null;
        btn.classList.remove('is-copied');
        btn.textContent = tr('Copy', 'Copy');
      };

      var finish = function (ok) {
        if (ok) {
          btn.textContent = tr('Copied', 'Copied');
          btn.classList.add('is-copied');
          if (status) status.textContent = tr('Email address copied to clipboard.', 'Email address copied to clipboard.');
        } else {
          btn.textContent = tr('Select', 'Select');
          if (status) status.textContent = tr(
            'Copying is not available in this browser. Please select the email address manually.',
            'Copying is not available in this browser. Please select the email address manually.'
          );
        }
        window.clearTimeout(timer);
        timer = window.setTimeout(reset, 2200);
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

      document.addEventListener('pi18n:change', reset);
      reset();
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
        : tr('Project inquiry', 'Project inquiry');
      var message = msgEl.value.trim();

      var subject = tr('Project inquiry — {type} — {name}', 'Project inquiry — {type} — {name}', {
        type: typeLabel,
        name: name
      });
      var body = tr('Hi Fayzulloh,', 'Hi Fayzulloh,') + '\n\n' + message + '\n\n— ' + name +
        '\nEmail: ' + email + '\n' + tr('Project type', 'Project type') + ': ' + typeLabel + '\n';
      var href = 'mailto:' + EMAIL + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);

      if (statusEl) {
        statusEl.textContent = '';
        statusEl.appendChild(document.createTextNode(
          tr('Opening your email app with the message prepared. If nothing opens, email',
            'Opening your email app with the message prepared. If nothing opens, email') + ' '
        ));
        var mail = el('a', 'text-link', EMAIL);
        mail.href = 'mailto:' + EMAIL;
        statusEl.appendChild(mail);
        statusEl.appendChild(document.createTextNode(' ' + tr('or message me on', 'or message me on') + ' '));
        var tg = el('a', 'text-link', tr('Telegram', 'Telegram'));
        tg.href = TELEGRAM;
        tg.target = '_blank';
        tg.rel = 'noopener noreferrer';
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
