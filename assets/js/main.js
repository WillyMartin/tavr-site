/* ==========================================================================
   «Таврические» — логика лендинга
   Bootstrap 5.3.9 (bundle) + собственный код без внешних зависимостей
   ========================================================================== */
(function () {
  'use strict';

  /* ------------------------------------------------------------------------
     НАСТРОЙКИ
     YANDEX_METRIKA_ID — номер счётчика Яндекс.Метрики.
     Пока пусто — аналитика не загружается. Метрика подключается только после
     согласия пользователя с cookie-баннером.
     ------------------------------------------------------------------------ */
  var YANDEX_METRIKA_ID = '';

  var CONSENT_KEY = 'tav_cookie_consent';
  var prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var metrikaLoaded = false;

  // Прячем .reveal только если JS реально работает (см. style.css: .js .reveal)
  document.documentElement.classList.add('js');

  document.addEventListener('DOMContentLoaded', function () {
    initHeader();
    initSubjectButtons();
    initMobileMenuLinks();
    initPhoneMask();
    initLeadForm();
    initReveal();
    initToTop();
    initCookieConsent();
    initPlaceholders();
    initActiveNav();
    initGoalTracking();
  });

  /* ---------- Шапка ---------- */
  function initHeader() {
    var header = document.getElementById('siteHeader');
    if (!header) return;
    var onScroll = function () {
      header.classList.toggle('is-scrolled', window.scrollY > 8);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  /* ---------- Выбор темы обращения и переход к форме ---------- */
  function setSubject(subject, product) {
    var topic = document.getElementById('topic');
    var productField = document.getElementById('productField');
    var comment = document.getElementById('comment');
    var allowed = ['price', 'stm', 'product', 'other'];

    if (topic && allowed.indexOf(subject) !== -1) {
      topic.value = subject;
      topic.classList.remove('is-invalid');
    }
    if (productField) {
      productField.value = (subject === 'product' && product) ? product : '';
    }
    if (comment) {
      if (subject === 'product' && product) {
        comment.placeholder = 'Например: ' + product + ' — фасовка, объём, сроки поставки…';
      } else if (subject === 'stm') {
        comment.placeholder = 'Опишите задачу: вид продукции, объём, фасовка, сроки…';
      } else if (subject === 'price') {
        comment.placeholder = 'Интересующие позиции, объёмы, сроки…';
      } else {
        comment.placeholder = 'Ваш вопрос…';
      }
    }
    var msg = document.getElementById('formMessage');
    if (msg) { msg.innerHTML = ''; msg.className = 'form-alert mt-3'; }
  }

  function goToForm() {
    var target = document.getElementById('lead-form');
    if (!target) return;
    target.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'start' });
    if (window.matchMedia && window.matchMedia('(min-width: 1200px)').matches) {
      window.setTimeout(function () {
        var name = document.getElementById('name');
        if (name) name.focus({ preventScroll: true });
      }, 550);
    }
  }

  function initSubjectButtons() {
    var buttons = document.querySelectorAll('[data-subject]');
    Array.prototype.forEach.call(buttons, function (btn) {
      btn.addEventListener('click', function (e) {
        e.preventDefault();
        setSubject(btn.getAttribute('data-subject'), btn.getAttribute('data-product') || '');

        var offcanvasEl = btn.closest('.offcanvas');
        if (offcanvasEl) {
          var oc = window.bootstrap && window.bootstrap.Offcanvas
            ? window.bootstrap.Offcanvas.getOrCreateInstance(offcanvasEl)
            : null;
          if (oc) {
            offcanvasEl.addEventListener('hidden.bs.offcanvas', goToForm, { once: true });
            oc.hide();
            return;
          }
        }
        goToForm();
      });
    });
  }

  /* ---------- Ссылки-якоря в мобильном меню ---------- */
  function initMobileMenuLinks() {
    var menu = document.getElementById('mobileMenu');
    if (!menu) return;
    var links = menu.querySelectorAll('a[href^="#"]');
    Array.prototype.forEach.call(links, function (link) {
      if (link.hasAttribute('data-subject')) return;
      link.addEventListener('click', function (e) {
        var href = link.getAttribute('href');
        if (!href || href === '#') return;
        var target = document.querySelector(href);
        if (!target) return;
        e.preventDefault();

        var go = function () {
          target.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'start' });
          if (history.replaceState) history.replaceState(null, '', href);
        };
        var oc = window.bootstrap && window.bootstrap.Offcanvas
          ? window.bootstrap.Offcanvas.getOrCreateInstance(menu)
          : null;
        if (oc) {
          menu.addEventListener('hidden.bs.offcanvas', go, { once: true });
          oc.hide();
        } else {
          go();
        }
      });
    });
  }

  /* ---------- Маска телефона ---------- */
  function formatPhone(value) {
    var digits = String(value || '').replace(/\D/g, '');
    if (!digits) return '';
    if (digits.charAt(0) === '8') digits = '7' + digits.slice(1);
    if (digits.charAt(0) !== '7') digits = '7' + digits;
    digits = digits.slice(0, 11);

    var res = '+7';
    if (digits.length > 1) res += ' (' + digits.slice(1, 4);
    if (digits.length >= 5) res += ') ' + digits.slice(4, 7);
    if (digits.length >= 8) res += '-' + digits.slice(7, 9);
    if (digits.length >= 10) res += '-' + digits.slice(9, 11);
    return res;
  }

  function isValidPhone(value) {
    var digits = String(value || '').replace(/\D/g, '');
    return digits.length === 11 && (digits.charAt(0) === '7' || digits.charAt(0) === '8');
  }

  function initPhoneMask() {
    var phone = document.getElementById('phone');
    if (!phone) return;

    phone.addEventListener('input', function () {
      // Если пользователь стирает символы, не подставляем "+7" насильно
      if (phone.value.replace(/\D/g, '') === '') {
        phone.value = '';
        phone.setCustomValidity('');
        phone.classList.remove('is-invalid');
        return;
      }
      phone.value = formatPhone(phone.value);
      phone.setCustomValidity('');
      phone.classList.remove('is-invalid');
    });

    phone.addEventListener('blur', function () {
      if (phone.value && !isValidPhone(phone.value)) {
        phone.setCustomValidity('Укажите телефон в формате +7 (XXX) XXX-XX-XX');
        phone.classList.add('is-invalid');
      } else {
        phone.setCustomValidity('');
        phone.classList.remove('is-invalid');
      }
    });
  }

  /* ---------- Форма заявки ---------- */
  function showFormMessage(type, html) {
    var box = document.getElementById('formMessage');
    if (!box) return;
    if (!html) {
      box.innerHTML = '';
      box.className = 'form-alert mt-3';
      return;
    }
    var cls = type === 'success'
      ? 'form-alert mt-3 alert alert-success'
      : 'form-alert mt-3 alert alert-danger';
    box.className = cls;
    box.innerHTML = html;
  }

  function initLeadForm() {
    var form = document.getElementById('leadForm');
    if (!form) return;

    var phone = document.getElementById('phone');
    var topic = document.getElementById('topic');
    var productField = document.getElementById('productField');
    var submitBtn = document.getElementById('submitBtn');
    var submitText = document.getElementById('submitText');
    var spinner = document.getElementById('submitSpinner');

    // Сброс ошибок при вводе
    var fields = form.querySelectorAll('input, select, textarea');
    Array.prototype.forEach.call(fields, function (field) {
      field.addEventListener('input', function () {
        field.classList.remove('is-invalid');
        if (field !== phone) field.setCustomValidity('');
      });
      field.addEventListener('change', function () {
        field.classList.remove('is-invalid');
      });
    });

    if (topic) {
      topic.addEventListener('change', function () {
        if (topic.value !== 'product' && productField) productField.value = '';
        if (topic.value === 'stm') {
          document.getElementById('comment').placeholder = 'Опишите задачу: вид продукции, объём, фасовка, сроки…';
        } else if (topic.value === 'product') {
          document.getElementById('comment').placeholder = 'Какая продукция интересует: пельмени, вареники, котлеты…';
        } else if (topic.value === 'other') {
          document.getElementById('comment').placeholder = 'Ваш вопрос…';
        } else {
          document.getElementById('comment').placeholder = 'Интересующие позиции, объёмы, сроки…';
        }
      });
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      showFormMessage();

      // Проверка телефона (кастомная валидность)
      if (phone) {
        if (phone.value && !isValidPhone(phone.value)) {
          phone.setCustomValidity('Укажите телефон в формате +7 (XXX) XXX-XX-XX');
          phone.classList.add('is-invalid');
        } else {
          phone.setCustomValidity('');
        }
      }

      if (!form.checkValidity()) {
        form.classList.add('was-validated');
        var firstInvalid = form.querySelector(':invalid');
        if (firstInvalid && firstInvalid.focus) firstInvalid.focus();
        return;
      }

      // Блокируем кнопку на время отправки
      if (submitBtn) submitBtn.disabled = true;
      if (spinner) spinner.classList.remove('d-none');
      if (submitText) submitText.textContent = 'Отправляем…';

      var fd = new FormData(form);
      // Если тема не «product», скрытое поле продукции не отправляем
      if (topic && topic.value !== 'product') fd.delete('product');

      fetch(form.getAttribute('action') || 'backend/send.php', {
        method: 'POST',
        body: fd,
        headers: { 'Accept': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
        credentials: 'same-origin'
      })
        .then(function (res) {
          return res.json().catch(function () { return null; }).then(function (data) {
            return { ok: res.ok, status: res.status, data: data };
          });
        })
        .then(function (result) {
          if (result.ok && result.data && result.data.ok) {
            showFormMessage('success', '<strong>Спасибо! Заявка отправлена.</strong> Мы свяжемся с вами в ближайшее время и отправим запрошенную информацию.');
            form.reset();
            form.classList.remove('was-validated');
            if (productField) productField.value = '';
            if (phone) { phone.setCustomValidity(''); phone.classList.remove('is-invalid'); }
            var comment = document.getElementById('comment');
            if (comment) comment.placeholder = 'Интересующие позиции, объёмы, сроки…';
            reachGoal('lead_form_sent');
          } else {
            var text = (result.data && result.data.message)
              ? result.data.message
              : 'Не удалось отправить заявку. Попробуйте ещё раз или напишите нам на <a href="mailto:sales@tavricheskie.ru">sales@tavricheskie.ru</a>.';
            showFormMessage('error', text);
          }
        })
        .catch(function () {
          var extra = window.location.protocol === 'file:'
            ? ' Форма работает на хостинге с PHP; для локальной проверки запустите serve.ps1.'
            : '';
          showFormMessage('error', 'Не удалось отправить заявку. Проверьте соединение или напишите нам на <a href="mailto:sales@tavricheskie.ru">sales@tavricheskie.ru</a>.' + extra);
        })
        .then(function () {
          if (submitBtn) submitBtn.disabled = false;
          if (spinner) spinner.classList.add('d-none');
          if (submitText) submitText.textContent = 'Отправить заявку';
        });
    });
  }

  /* ---------- Появление блоков при скролле ---------- */
  function initReveal() {
    var items = document.querySelectorAll('.reveal');
    if (!items.length) return;
    if (!('IntersectionObserver' in window) || prefersReduced) {
      Array.prototype.forEach.call(items, function (el) { el.classList.add('is-visible'); });
      return;
    }
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });

    Array.prototype.forEach.call(items, function (el) { observer.observe(el); });
  }

  /* ---------- Кнопка «Наверх» ---------- */
  function initToTop() {
    var btn = document.getElementById('toTop');
    if (!btn) return;
    var onScroll = function () {
      btn.classList.toggle('is-visible', window.scrollY > 600);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    btn.addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: prefersReduced ? 'auto' : 'smooth' });
    });
  }

  /* ---------- Активный пункт меню ---------- */
  function initActiveNav() {
    var links = document.querySelectorAll('#desktopNav .nav-link[href^="#"]');
    if (!links.length || !('IntersectionObserver' in window)) return;

    var map = {};
    var sections = [];
    Array.prototype.forEach.call(links, function (link) {
      var id = link.getAttribute('href').slice(1);
      var section = document.getElementById(id);
      if (section) {
        map[id] = link;
        sections.push(section);
      }
    });
    if (!sections.length) return;

    var setActive = function (id) {
      Array.prototype.forEach.call(links, function (link) {
        link.classList.toggle('active', link.getAttribute('href') === '#' + id);
      });
    };

    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) setActive(entry.target.id);
      });
    }, { rootMargin: '-45% 0px -50% 0px', threshold: 0 });

    sections.forEach(function (section) { observer.observe(section); });

    // Если прокрутили к самому верху — снимаем активный пункт
    window.addEventListener('scroll', function () {
      if (window.scrollY < 200) setActive('');
    }, { passive: true });
  }

  /* ---------- Яндекс.Метрика и цели ---------- */
  function loadMetrika() {
    if (metrikaLoaded || !YANDEX_METRIKA_ID) return;
    metrikaLoaded = true;

    (function (m, e, t, r, i, k, a) {
      m[i] = m[i] || function () { (m[i].a = m[i].a || []).push(arguments); };
      m[i].l = 1 * new Date();
      for (var j = 0; j < document.scripts.length; j++) {
        if (document.scripts[j].src === r) { return; }
      }
      k = e.createElement(t);
      a = e.getElementsByTagName(t)[0];
      k.async = 1;
      k.src = r;
      a.parentNode.insertBefore(k, a);
    })(window, document, 'script', 'https://mc.yandex.ru/metrika/tag.js', 'ym');

    window.ym(YANDEX_METRIKA_ID, 'init', {
      clickmap: true,
      trackLinks: true,
      accurateTrackBounce: true,
      webvisor: false
    });
  }

  function reachGoal(goal) {
    if (!YANDEX_METRIKA_ID) return;
    if (typeof window.ym === 'function') {
      try { window.ym(YANDEX_METRIKA_ID, 'reachGoal', goal); } catch (err) { /* noop */ }
    }
  }

  function initCookieConsent() {
    var banner = document.getElementById('cookieBanner');
    var accept = document.getElementById('cookieAccept');

    var hasConsent = false;
    try { hasConsent = window.localStorage.getItem(CONSENT_KEY) === '1'; } catch (err) { hasConsent = false; }

    if (hasConsent) {
      loadMetrika();
    } else if (banner) {
      banner.classList.add('is-visible');
    }

    if (accept) {
      accept.addEventListener('click', function () {
        try { window.localStorage.setItem(CONSENT_KEY, '1'); } catch (err) { /* noop */ }
        if (banner) banner.classList.remove('is-visible');
        loadMetrika();
      });
    }
  }

  function initGoalTracking() {
    // Клики по телефону, e-mail и мессенджерам
    document.addEventListener('click', function (e) {
      var link = e.target.closest ? e.target.closest('a[href]') : null;
      if (!link) return;
      var href = link.getAttribute('href') || '';
      if (href.indexOf('tel:') === 0) reachGoal('phone_click');
      else if (href.indexOf('mailto:') === 0) reachGoal('email_click');
      else if (link.classList.contains('messenger-chip')) reachGoal('messenger_click');
    });
  }

  /* ---------- Ссылки-заглушки (телефон, мессенджеры) ---------- */
  function initPlaceholders() {
    var items = document.querySelectorAll('[data-placeholder]');
    Array.prototype.forEach.call(items, function (el) {
      el.addEventListener('click', function (e) {
        e.preventDefault();
      });
    });
  }
})();
