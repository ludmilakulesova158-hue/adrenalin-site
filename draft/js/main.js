/* Лазертаг-клуб «Адреналин» — интерактив первого экрана (черновик) */
(function () {
  'use strict';

  /* ---------- Мобильное меню ---------- */
  var burger = document.querySelector('.burger');
  var menu = document.getElementById('mobile-menu');

  if (burger && menu) {
    var setMenu = function (open) {
      burger.setAttribute('aria-expanded', open ? 'true' : 'false');
      burger.setAttribute('aria-label', open ? 'Закрыть меню' : 'Открыть меню');
      if (open) {
        menu.removeAttribute('hidden');
      } else {
        menu.setAttribute('hidden', '');
      }
    };

    burger.addEventListener('click', function () {
      setMenu(burger.getAttribute('aria-expanded') !== 'true');
    });

    menu.addEventListener('click', function (event) {
      if (event.target.closest('a')) {
        setMenu(false);
      }
    });

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && burger.getAttribute('aria-expanded') === 'true') {
        setMenu(false);
        burger.focus();
      }
    });
  }

  /* ---------- Мобильный герой: кнопки под слайдером ---------- */
  var heroContent = document.querySelector('.hero__content');
  var heroMedia = document.querySelector('.hero__media');
  var heroActions = document.querySelector('.hero__actions');

  if (heroContent && heroMedia && heroActions && window.matchMedia) {
    var heroMq = window.matchMedia('(max-width: 767.98px)');
    var placeHeroActions = function () {
      if (heroMq.matches) {
        if (heroMedia.nextSibling !== heroActions) {
          heroMedia.parentNode.insertBefore(heroActions, heroMedia.nextSibling);
        }
      } else if (heroActions.parentNode !== heroContent) {
        heroContent.appendChild(heroActions);
      }
    };
    placeHeroActions();
    if (heroMq.addEventListener) {
      heroMq.addEventListener('change', placeHeroActions);
    } else if (heroMq.addListener) {
      heroMq.addListener(placeHeroActions);
    }
  }

  /* ---------- Фото-слайдер главного экрана ---------- */
  function ensureHeroSlideImage(slide) {
    if (!slide) {
      return;
    }
    var img = slide.querySelector('img');
    if (!img) {
      return;
    }
    var full = img.getAttribute('data-src');
    if (!full || img.getAttribute('src')) {
      return;
    }
    var small = img.getAttribute('data-src-720');
    var wAttr = parseInt(img.getAttribute('width'), 10);
    if (small && isFinite(wAttr) && wAttr > 720) {
      img.srcset = small + ' 720w, ' + full + ' ' + wAttr + 'w';
      img.sizes = '(max-width: 767.98px) calc(100vw - 33px), (max-width: 1023.98px) 654px, 627px';
    }
    img.src = full;
  }

  var heroSwipeGuard = 0;
  var slider = document.querySelector('[data-slider]');

  if (slider) {
    var viewport = slider.querySelector('[data-slider-viewport]');
    var slides = Array.prototype.slice.call(slider.querySelectorAll('.hero-slide'));
    var dotsBox = slider.querySelector('.slider__dots');
    var prevBtn = slider.querySelector('[data-slider-prev]');
    var nextBtn = slider.querySelector('[data-slider-next]');
    var pauseBtn = slider.querySelector('[data-slider-pause]');
    var total = slides.length;
    var current = Math.max(0, slides.findIndex(function (s) { return s.classList.contains('is-active'); }));
    var timer = null;
    var DELAY = 6000;
    var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var userPaused = false;
    var hoverPaused = false;
    var focusPaused = false;
    var dots = [];

    var heroPreloadTimer = null;

    function scheduleNextSlidePreload() {
      if (heroPreloadTimer) {
        window.clearTimeout(heroPreloadTimer);
      }
      if (total < 2) {
        return;
      }
      heroPreloadTimer = window.setTimeout(function () {
        if (document.hidden || document.documentElement.classList.contains('lightbox-open')) {
          return;
        }
        ensureHeroSlideImage(slides[(current + 1) % total]);
      }, 4200);
    }

    function captionOf(slide) {
      return (slide.getAttribute('data-caption') || '').trim();
    }

    function render() {
      ensureHeroSlideImage(slides[current]);
      slides.forEach(function (slide, i) {
        var active = i === current;
        slide.classList.toggle('is-active', active);
        slide.setAttribute('aria-hidden', active ? 'false' : 'true');
      });
      dots.forEach(function (dot, i) {
        if (i === current) {
          dot.setAttribute('aria-current', 'true');
        } else {
          dot.removeAttribute('aria-current');
        }
      });
    }

    function goTo(index, manual) {
      current = ((index % total) + total) % total;
      render();
      scheduleNextSlidePreload();
      if (manual) {
        restartAutoplay();
      }
    }

    function next(manual) {
      goTo(current + 1, manual);
    }

    function prev(manual) {
      goTo(current - 1, manual);
    }

    function stopAutoplay() {
      if (timer) {
        window.clearInterval(timer);
        timer = null;
      }
    }

    function startAutoplay() {
      if (reduced || userPaused || hoverPaused || focusPaused || document.hidden || total < 2) {
        return;
      }
      stopAutoplay();
      timer = window.setInterval(function () {
        if (document.documentElement.classList.contains('lightbox-open')) {
          return;
        }
        goTo(current + 1, false);
      }, DELAY);
    }

    function restartAutoplay() {
      stopAutoplay();
      startAutoplay();
    }

    function syncPauseButton() {
      if (!pauseBtn) {
        return;
      }
      pauseBtn.setAttribute('data-paused', userPaused ? 'true' : 'false');
      pauseBtn.setAttribute('aria-pressed', userPaused ? 'true' : 'false');
      pauseBtn.setAttribute('aria-label', userPaused ? 'Запустить автопрокрутку' : 'Пауза автопрокрутки');
    }

    /* Точки-индикаторы */
    slides.forEach(function (slide, i) {
      var dot = document.createElement('button');
      dot.type = 'button';
      dot.className = 'slider__dot';
      dot.setAttribute('aria-label', 'Фото ' + (i + 1) + ' из ' + total + ': ' + captionOf(slide));
      dot.addEventListener('click', function () {
        goTo(i, true);
      });
      dotsBox.appendChild(dot);
      dots.push(dot);
    });

    if (prevBtn) {
      prevBtn.addEventListener('click', function () {
        prev(true);
      });
    }

    if (nextBtn) {
      nextBtn.addEventListener('click', function () {
        next(true);
      });
    }

    if (pauseBtn) {
      if (reduced || total < 2) {
        pauseBtn.hidden = true;
      } else {
        pauseBtn.addEventListener('click', function () {
          userPaused = !userPaused;
          // Явный «плей» снимает паузу от наведения/фокуса на кнопке
          hoverPaused = false;
          focusPaused = false;
          syncPauseButton();
          if (userPaused) {
            stopAutoplay();
          } else {
            restartAutoplay();
          }
        });
      }
    }

    slider.addEventListener('keydown', function (event) {
      if (event.key === 'ArrowLeft') {
        prev(true);
      } else if (event.key === 'ArrowRight') {
        next(true);
      }
    });

    /* Пауза при наведении и фокусе */
    slider.addEventListener('pointerenter', function (event) {
      if (event.pointerType !== 'mouse') {
        return;
      }
      hoverPaused = true;
      stopAutoplay();
    });

    slider.addEventListener('pointerleave', function (event) {
      if (event.pointerType !== 'mouse') {
        return;
      }
      hoverPaused = false;
      startAutoplay();
    });

    slider.addEventListener('focusin', function () {
      focusPaused = true;
      stopAutoplay();
    });

    slider.addEventListener('focusout', function () {
      focusPaused = false;
      startAutoplay();
    });

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        stopAutoplay();
      } else {
        startAutoplay();
      }
    });

    /* Свайп на тач-устройствах */
    var startX = 0;
    var startY = 0;
    var tracking = false;

    viewport.addEventListener('pointerdown', function (event) {
      if (event.pointerType === 'mouse') {
        return;
      }
      tracking = true;
      startX = event.clientX;
      startY = event.clientY;
    });

    viewport.addEventListener('pointerup', function (event) {
      if (!tracking) {
        return;
      }
      tracking = false;
      var dx = event.clientX - startX;
      var dy = event.clientY - startY;
      if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        heroSwipeGuard = Date.now();
        if (dx < 0) {
          next(true);
        } else {
          prev(true);
        }
      }
    });

    viewport.addEventListener('pointercancel', function () {
      tracking = false;
    });

    render();
    syncPauseButton();
    startAutoplay();
    scheduleNextSlidePreload();
  }

  /* ---------- Галереи фото «О клубе» (на мобильном — лента с перелистыванием) ---------- */
  var aboutGalleries = Array.prototype.slice.call(document.querySelectorAll('[data-gallery]'));

  aboutGalleries.forEach(function (gallery) {
    var track = gallery.querySelector('[data-gallery-track]');
    var dotsBox = gallery.querySelector('[data-gallery-dots]');
    var prevBtn = gallery.querySelector('[data-gallery-prev]');
    var nextBtn = gallery.querySelector('[data-gallery-next]');
    var bar = gallery.querySelector('.about-gallery__bar');
    if (!track || !dotsBox || !prevBtn || !nextBtn) {
      return;
    }
    var items = Array.prototype.slice.call(track.querySelectorAll('.about-photo, .review-card'));
    var total = items.length;
    if (!total) {
      return;
    }
    var current = 0;
    var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var dots = [];

    if (bar) {
      bar.hidden = false;
    }

    function stepSize() {
      var style = window.getComputedStyle(track);
      var gap = parseFloat(style.columnGap || style.gap) || 0;
      return items[0].getBoundingClientRect().width + gap;
    }

    function isScrollable() {
      return track.scrollWidth > track.clientWidth + 1;
    }

    function setState(index) {
      current = Math.max(0, Math.min(total - 1, index));
      dots.forEach(function (dot, i) {
        if (i === current) {
          dot.setAttribute('aria-current', 'true');
        } else {
          dot.removeAttribute('aria-current');
        }
      });
      prevBtn.disabled = current <= 0;
      nextBtn.disabled = current >= total - 1;
    }

    function goTo(index) {
      var target = Math.max(0, Math.min(total - 1, index));
      var left = Math.round(target * stepSize());
      var maxScroll = track.scrollWidth - track.clientWidth;
      if (left > maxScroll) {
        left = maxScroll;
      }
      if (left < 0) {
        left = 0;
      }
      if (typeof track.scrollTo === 'function') {
        track.scrollTo({ left: left, behavior: reduced ? 'auto' : 'smooth' });
      } else {
        track.scrollLeft = left;
      }
      setState(target);
    }

    function syncFromScroll() {
      if (!isScrollable()) {
        return;
      }
      var step = stepSize();
      setState(step ? Math.round(track.scrollLeft / step) : 0);
    }

    items.forEach(function (item, index) {
      var dot = document.createElement('button');
      dot.type = 'button';
      dot.className = 'about-gallery__dot';
      var label = item.getAttribute('data-gallery-label');
      if (!label) {
        var cap = item.querySelector('figcaption');
        var capText = cap ? cap.textContent.replace(/\s+/g, ' ').trim() : '';
        label = 'Фото ' + (index + 1) + (capText ? ': ' + capText : '');
      }
      dot.setAttribute('aria-label', label);
      dot.addEventListener('click', function () {
        goTo(index);
      });
      dotsBox.appendChild(dot);
      dots.push(dot);
    });

    prevBtn.addEventListener('click', function () {
      goTo(current - 1);
    });
    nextBtn.addEventListener('click', function () {
      goTo(current + 1);
    });

    var ticking = false;
    track.addEventListener('scroll', function () {
      if (ticking) {
        return;
      }
      ticking = true;
      window.requestAnimationFrame(function () {
        ticking = false;
        syncFromScroll();
      });
    }, { passive: true });

    window.addEventListener('resize', syncFromScroll);
    gallery.addEventListener('keydown', function (event) {
      if (!isScrollable()) {
        return;
      }
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        goTo(current - 1);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        goTo(current + 1);
      }
    });

    setState(0);
  });

  /* ---------- Активный пункт меню: волна остаётся у текущего раздела ---------- */
  var navLinks = Array.prototype.slice.call(document.querySelectorAll('.nav__link[href^="#"]'));
  var navSections = navLinks.map(function (link) {
    var id = link.getAttribute('href').slice(1);
    return { link: link, section: id ? document.getElementById(id) : null };
  }).filter(function (item) {
    return item.section;
  });

  if (navSections.length) {
    var navTicking = false;
    var updateNavActive = function () {
      var probe = 110;
      var current = null;
      var doc = document.documentElement;
      if (window.innerHeight + window.scrollY >= doc.scrollHeight - 2) {
        current = navSections[navSections.length - 1];
      } else {
        navSections.forEach(function (item) {
          if (item.section.getBoundingClientRect().top <= probe) {
            current = item;
          }
        });
      }
      navSections.forEach(function (item) {
        var active = item === current;
        item.link.classList.toggle('is-active', active);
        if (active) {
          item.link.setAttribute('aria-current', 'location');
        } else {
          item.link.removeAttribute('aria-current');
        }
      });
    };
    var requestNavUpdate = function () {
      if (navTicking) {
        return;
      }
      navTicking = true;
      window.requestAnimationFrame(function () {
        navTicking = false;
        updateNavActive();
      });
    };
    window.addEventListener('scroll', requestNavUpdate, { passive: true });
    window.addEventListener('resize', requestNavUpdate);
    window.addEventListener('load', requestNavUpdate);
    navLinks.forEach(function (link) {
      link.addEventListener('click', function () {
        var id = link.getAttribute('href').slice(1);
        var section = id ? document.getElementById(id) : null;
        if (!section) {
          return;
        }
        navSections.forEach(function (item) {
          var active = item.link === link;
          item.link.classList.toggle('is-active', active);
          if (active) {
            item.link.setAttribute('aria-current', 'location');
          } else {
            item.link.removeAttribute('aria-current');
          }
        });
      });
    });
    updateNavActive();
  }

  /* ---------- Ответы на вопросы: один аккордеон на мобильном ---------- */
  var faqItems = Array.prototype.slice.call(document.querySelectorAll('.faq-item'));

  if (faqItems.length) {
    var faqMobile = window.matchMedia('(max-width: 1023.98px)');
    var faqDefaults = faqItems.filter(function (item) {
      return item.hasAttribute('data-faq-default-open');
    });

    var closeFaqOthers = function (current) {
      faqItems.forEach(function (item) {
        if (item !== current && item.open) {
          item.open = false;
        }
      });
    };

    faqItems.forEach(function (item) {
      item.addEventListener('toggle', function () {
        if (faqMobile.matches && item.open) {
          closeFaqOthers(item);
        }
      });
    });

    var syncFaqView = function () {
      if (!faqMobile.matches) {
        return;
      }
      var secondDefault = faqDefaults[1];
      if (secondDefault && secondDefault.open) {
        var otherOpen = faqItems.some(function (item) {
          return item !== secondDefault && item.open;
        });
        if (otherOpen) {
          secondDefault.open = false;
        }
      }
      var openItems = faqItems.filter(function (item) {
        return item.open;
      });
      if (openItems.length > 1) {
        closeFaqOthers(openItems[0]);
      }
    };

    syncFaqView();
    if (faqMobile.addEventListener) {
      faqMobile.addEventListener('change', syncFaqView);
    } else if (faqMobile.addListener) {
      faqMobile.addListener(syncFaqView);
    }
  }

  /* ---------- «О клубе»: обе сетки 3×2 одной высоты, верх — по H3 «Командной игры» ---------- */
  var aboutSection = document.getElementById('about');

  if (aboutSection) {
    var syncAboutCollages = function () {
      var gamePart = aboutSection.querySelector('.about-part--game');
      if (!gamePart) {
        return;
      }
      var title = gamePart.querySelector('.about__tagline');
      var aside = gamePart.querySelector('.about-part__aside');
      if (!title || !aside) {
        return;
      }
      var titleRect = title.getBoundingClientRect();
      var asideRect = aside.getBoundingClientRect();
      var offset = asideRect.top - titleRect.top;
      var total = offset + asideRect.height;
      aboutSection.style.setProperty('--about-head-offset', offset.toFixed(2) + 'px');
      aboutSection.style.setProperty('--about-collage-h', total.toFixed(2) + 'px');
    };

    syncAboutCollages();
    window.addEventListener('resize', syncAboutCollages);
    window.addEventListener('load', syncAboutCollages);
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(syncAboutCollages);
    }
  }

  /* ---------- Лайтбокс: слайдер героя, фото «О клубе» и «Квестов» ---------- */
  var lightbox = document.querySelector('[data-lightbox]');
  var lbHero = Array.prototype.slice.call(document.querySelectorAll('.hero-slide'));
  var lbAbout = Array.prototype.slice.call(document.querySelectorAll('.about__gallery .about-photo'));
  var lbQuests = Array.prototype.slice.call(document.querySelectorAll('.quests__collage .quests-photo'));
  var lbAll = lbAbout.concat(lbQuests, lbHero);

  if (lightbox && lbAll.length) {
    var lbImg = lightbox.querySelector('[data-lightbox-img]');
    var lbCap = lightbox.querySelector('[data-lightbox-cap]');
    var lbCounter = lightbox.querySelector('[data-lightbox-counter]');
    var lbClose = lightbox.querySelector('[data-lightbox-close]');
    var lbPrev = lightbox.querySelector('[data-lightbox-prev]');
    var lbNext = lightbox.querySelector('[data-lightbox-next]');
    var lbActive = lbAll;
    var lbIndex = 0;
    var lbOpener = null;

    var renderLightbox = function (index) {
      var total = lbActive.length;
      lbIndex = ((index % total) + total) % total;
      var item = lbActive[lbIndex];
      var img = item.querySelector('img');
      var cap = item.querySelector('figcaption');
      if (img) {
        if (item.classList && item.classList.contains('hero-slide')) {
          ensureHeroSlideImage(item);
        }
        var fullSrc = img.getAttribute('data-full') || img.getAttribute('data-src') || img.currentSrc || img.src;
        lbImg.src = fullSrc || '';
        lbImg.alt = img.alt || '';
      }
      var capText = cap ? cap.textContent.replace(/\s+/g, ' ').trim() : (item.getAttribute('data-caption') || '').trim();
      lbCap.textContent = capText;
      lbCounter.textContent = (lbIndex + 1) + ' / ' + total;
    };

    var openLightbox = function (group, index, opener) {
      if (!group || !group.length) {
        return;
      }
      lbActive = group;
      lbOpener = opener || null;
      renderLightbox(index);
      if (typeof lightbox.showModal === 'function') {
        if (!lightbox.open) {
          lightbox.showModal();
        }
      } else {
        lightbox.setAttribute('open', '');
      }
      document.documentElement.classList.add('lightbox-open');
      lbClose.focus();
    };

    var closeLightbox = function () {
      if (typeof lightbox.close === 'function' && lightbox.open) {
        lightbox.close();
      } else {
        lightbox.removeAttribute('open');
        document.documentElement.classList.remove('lightbox-open');
        if (lbOpener) {
          lbOpener.focus();
          lbOpener = null;
        }
      }
    };

    lbAll.forEach(function (item) {
      var zoomBtn = item.querySelector('[data-lightbox-open]');
      if (zoomBtn) {
        zoomBtn.addEventListener('click', function () {
          var isHero = item.classList.contains('hero-slide');
          if (isHero && Date.now() - heroSwipeGuard < 400) {
            return;
          }
          var group = isHero ? lbHero : (item.classList.contains('quests-photo') ? lbQuests : lbAbout);
          openLightbox(group, group.indexOf(item), zoomBtn);
        });
      }
    });

    lbClose.addEventListener('click', closeLightbox);
    lbPrev.addEventListener('click', function () {
      renderLightbox(lbIndex - 1);
    });
    lbNext.addEventListener('click', function () {
      renderLightbox(lbIndex + 1);
    });

    lightbox.addEventListener('click', function (event) {
      if (event.target === lightbox) {
        closeLightbox();
      }
    });

    lightbox.addEventListener('keydown', function (event) {
      if (event.key === 'ArrowLeft') {
        renderLightbox(lbIndex - 1);
      } else if (event.key === 'ArrowRight') {
        renderLightbox(lbIndex + 1);
      }
    });

    lightbox.addEventListener('close', function () {
      document.documentElement.classList.remove('lightbox-open');
      if (lbOpener) {
        lbOpener.focus();
        lbOpener = null;
      }
    });

    /* Свайп по фото в лайтбоксе */
    var lbStartX = 0;
    var lbStartY = 0;
    var lbTracking = false;

    lightbox.addEventListener('pointerdown', function (event) {
      if (event.pointerType === 'mouse') {
        return;
      }
      lbTracking = true;
      lbStartX = event.clientX;
      lbStartY = event.clientY;
    });

    lightbox.addEventListener('pointerup', function (event) {
      if (!lbTracking) {
        return;
      }
      lbTracking = false;
      var dx = event.clientX - lbStartX;
      var dy = event.clientY - lbStartY;
      if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        renderLightbox(lbIndex + (dx < 0 ? 1 : -1));
      }
    });

    lightbox.addEventListener('pointercancel', function () {
      lbTracking = false;
    });
  }

  /* ---------- Цены: рендер карточек из data/prices.json (файл правит админка) ---------- */
  var pricesRoot = document.querySelector('[data-prices]');
  if (pricesRoot) {
    var pricesGrid = pricesRoot.querySelector('[data-prices-grid]');
    var pricesError = pricesRoot.querySelector('[data-prices-error]');
    var formatPrice = function (value) {
      return String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');
    };
    /* Типографика для текстов из JSON: короткие слова и тире не остаются в конце строки
       и привязываются к следующему слову (данные в JSON не меняются).
       Односимвольные предлоги справа к предыдущему слову не приклеиваем: иначе в узких
       карточках получаются длинные неразрывные цепочки вроде «игры с инструктажем и перерывами»,
       которые не переносятся и вылезают за край карточки. */
    var typoShort = {};
    'в на с к у о об от до по из за для при про через без между над под перед около после кроме и или а но не что как же ли бы то со во ко ни'
      .split(' ').forEach(function (w) { typoShort[w] = true; });
    var typoNorm = function (word) {
      return word
        .replace(/^[«»„“"'(\[]+/, '')
        .replace(/[«»„“"')\]\],.;:!?…]+$/, '')
        .toLowerCase();
    };
    var bindTypos = function (text) {
      if (!text) {
        return '';
      }
      var parts = String(text).replace(/\u00a0/g, ' ').match(/\s+|\S+/g);
      if (!parts) {
        return String(text);
      }
      var isSpace = function (tok) { return /^\s+$/.test(tok); };
      for (var i = 1; i < parts.length - 1; i++) {
        if (parts[i] === ' ' && !isSpace(parts[i - 1]) && !isSpace(parts[i + 1])) {
          var left = typoNorm(parts[i - 1]);
          if (typoShort[left] || left === '—') {
            parts[i] = '\u00a0';
          }
        }
      }
      return parts.join('');
    };
    var renderPrices = function (data) {
      if (!pricesGrid) {
        return;
      }
      var items = data && Array.isArray(data.items) ? data.items : [];
      var currency = data && typeof data.currency === 'string' && data.currency ? data.currency : '\u20bd';
      pricesGrid.textContent = '';
      items.forEach(function (item) {
        if (!item || typeof item !== 'object') {
          return;
        }
        var card = document.createElement('article');
        var theme = item.theme === 'navy' || item.theme === 'sky' ? item.theme : 'sun';
        card.className = 'prices__card prices__card--' + theme;

        var top = document.createElement('div');
        top.className = 'prices__top';
        var name = document.createElement('h3');
        name.className = 'prices__name';
        name.textContent = bindTypos(item.title);
        top.appendChild(name);
        if (item.condition) {
          var cond = document.createElement('span');
          cond.className = 'prices__cond';
          cond.textContent = bindTypos(item.condition);
          top.appendChild(cond);
        }
        card.appendChild(top);

        var price = Number(item.price);
        if (!isFinite(price) || price < 0) {
          price = 0;
        }
        var percent = Number(item.discountPercent);
        if (!isFinite(percent) || percent <= 0) {
          percent = 0;
        }
        if (percent > 100) {
          percent = 100;
        }
        var finalPrice = percent ? Math.round(price * (100 - percent) / 100) : price;

        var priceRow = document.createElement('p');
        priceRow.className = 'prices__price';
        var amount = document.createElement('span');
        amount.className = 'prices__amount';
        amount.textContent = formatPrice(finalPrice) + '\u00a0' + currency;
        priceRow.appendChild(amount);
        if (percent) {
          var oldPrice = document.createElement('s');
          oldPrice.className = 'prices__old';
          oldPrice.textContent = formatPrice(price) + '\u00a0' + currency;
          priceRow.appendChild(oldPrice);
        }
        card.appendChild(priceRow);

        if (item.unit) {
          var unit = document.createElement('p');
          unit.className = 'prices__unit';
          unit.textContent = bindTypos(item.unit);
          card.appendChild(unit);
        }

        if (percent) {
          var badge = document.createElement('p');
          badge.className = 'prices__badge';
          badge.textContent = bindTypos('\u0421\u043a\u0438\u0434\u043a\u0430 ' + percent + '%' + (item.discountLabel ? ' ' + String(item.discountLabel) : ''));
          card.appendChild(badge);
        }

        var includes = document.createElement('p');
        includes.className = 'prices__includes';
        includes.textContent = '\u0412 \u0441\u0442\u043e\u0438\u043c\u043e\u0441\u0442\u044c \u0432\u0445\u043e\u0434\u0438\u0442';
        card.appendChild(includes);

        var list = document.createElement('ul');
        list.className = 'prices__features';
        var features = Array.isArray(item.features) ? item.features : [];
        features.forEach(function (text) {
          if (!text) {
            return;
          }
          var li = document.createElement('li');
          li.className = 'prices__feature';
          var ico = document.createElement('span');
          ico.className = 'prices__check';
          ico.setAttribute('aria-hidden', 'true');
          ico.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" focusable="false"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="2"/><path d="m8 12.4 2.5 2.5 5.5-5.7" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
          var span = document.createElement('span');
          span.textContent = bindTypos(text);
          li.appendChild(ico);
          li.appendChild(span);
          list.appendChild(li);
        });
        card.appendChild(list);
        pricesGrid.appendChild(card);
      });
      pricesGrid.setAttribute('data-count', String(pricesGrid.children.length));
      if (items.length) {
        pricesRoot.classList.remove('is-empty');
      } else {
        pricesRoot.classList.add('is-empty');
      }
      pricesRoot.removeAttribute('aria-busy');
    };
    var showPricesError = function () {
      pricesRoot.removeAttribute('aria-busy');
      pricesRoot.classList.add('is-error');
      if (pricesError) {
        pricesError.hidden = false;
      }
    };
    if (window.fetch) {
      fetch('data/prices.json', { cache: 'no-cache' })
        .then(function (response) {
          if (!response.ok) {
            throw new Error('HTTP ' + response.status);
          }
          return response.json();
        })
        .then(renderPrices)
        .catch(showPricesError);
    } else {
      showPricesError();
    }
  }


  /* ---------- Наши фото: рендер галереи из data/photos.json (файл правит админка) ---------- */
  var galleryRoot = document.querySelector('[data-photos]');
  if (galleryRoot) {
    var galleryGrid = galleryRoot.querySelector('[data-photos-grid]');
    var galleryMore = galleryRoot.querySelector('[data-photos-more]');
    var galleryError = galleryRoot.querySelector('[data-photos-error]');
    var galleryLightboxItems = [];
    var galleryShown = 0;
    var galleryMqWide = window.matchMedia ? window.matchMedia('(min-width: 1024px)') : null;
    var galleryMqTablet = window.matchMedia ? window.matchMedia('(min-width: 640px)') : null;
    var galleryZoomSvg = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" focusable="false"><circle cx="10.5" cy="10.5" r="6.2" stroke="currentColor" stroke-width="2"/><path d="m15.3 15.3 4.3 4.3M10.5 8v5M8 10.5h5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';

    /* Сколько фото показывать сразу и какой порцией добавлять:
       десктоп ≥1024 — превью 7, порция 4 (ряд 4 колонки);
       планшет 640–1023 — превью 5, порция 6 (два ряда по 3);
       телефон ≤639 — превью 5, порция 4 (две пары). */
    var galleryLimit = function () {
      return galleryMqWide && galleryMqWide.matches ? 7 : 5;
    };
    var galleryStep = function () {
      if (galleryMqWide && galleryMqWide.matches) {
        return 4;
      }
      if (galleryMqTablet && galleryMqTablet.matches) {
        return 6;
      }
      return 4;
    };
    var syncGallery = function () {
      if (!galleryGrid) {
        return;
      }
      var total = galleryLightboxItems.length;
      var limit = galleryLimit();
      if (galleryShown < limit) {
        galleryShown = Math.min(total, limit);
      }
      if (galleryShown > total) {
        galleryShown = total;
      }
      var items = galleryGrid.children;
      for (var i = 0; i < items.length; i++) {
        var hide = i >= galleryShown;
        if (hide) {
          items[i].hidden = true;
          items[i].classList.remove('is-new');
        } else {
          items[i].hidden = false;
        }
      }
      if (galleryMore) {
        galleryMore.hidden = galleryShown >= total;
      }
    };
    var revealGalleryItems = function (from, to) {
      if (!galleryGrid) {
        return;
      }
      var items = galleryGrid.children;
      for (var i = from; i < to; i++) {
        if (!items[i]) {
          continue;
        }
        items[i].classList.add('is-new');
        (function (el) {
          var clear = function () {
            el.classList.remove('is-new');
            el.removeEventListener('animationend', clear);
          };
          el.addEventListener('animationend', clear);
          setTimeout(clear, 650);
        })(items[i]);
      }
    };
    var renderGallery = function (data) {
      if (!galleryGrid) {
        return;
      }
      var items = data && Array.isArray(data.items) ? data.items : [];
      galleryGrid.textContent = '';
      galleryLightboxItems = [];
      galleryShown = 0;
      items.forEach(function (item) {
        if (!item || typeof item !== 'object' || !item.file) {
          return;
        }
        var li = document.createElement('li');
        li.className = 'gallery__item' + (item.wide ? ' gallery__item--wide' : '');
        var fig = document.createElement('figure');
        fig.className = 'gallery-photo';
        var img = document.createElement('img');
        var preview = item.preview ? String(item.preview) : '';
        var file = String(item.file);
        img.src = preview || file;
        img.alt = item.alt ? String(item.alt) : '';
        var w = Number(item.width);
        var h = Number(item.height);
        if (isFinite(w) && w > 0 && isFinite(h) && h > 0) {
          img.width = Math.round(w);
          img.height = Math.round(h);
        }
        if (preview && isFinite(w) && w > 600) {
          img.srcset = preview + ' 600w, ' + file + ' ' + Math.round(w) + 'w';
          img.sizes = item.wide
            ? '(max-width: 639.98px) 100vw, (max-width: 1023.98px) 66vw, 610px'
            : '(max-width: 639.98px) 50vw, (max-width: 1023.98px) 33vw, 295px';
        }
        img.setAttribute('data-full', file);
        img.loading = 'lazy';
        img.decoding = 'async';
        fig.appendChild(img);
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'gallery-photo__zoom';
        btn.setAttribute('data-lightbox-open', '');
        btn.setAttribute('aria-label', item.alt ? 'Увеличить фото: ' + String(item.alt) : 'Увеличить фото');
        var ico = document.createElement('span');
        ico.className = 'gallery-photo__ico';
        ico.setAttribute('aria-hidden', 'true');
        ico.innerHTML = galleryZoomSvg;
        btn.appendChild(ico);
        fig.appendChild(btn);
        li.appendChild(fig);
        galleryGrid.appendChild(li);
        var index = galleryLightboxItems.length;
        galleryLightboxItems.push(fig);
        if (typeof openLightbox === 'function') {
          btn.addEventListener('click', function () {
            openLightbox(galleryLightboxItems, index, btn);
          });
        }
      });
      galleryShown = Math.min(galleryLightboxItems.length, galleryLimit());
      syncGallery();
      if (items.length) {
        galleryRoot.classList.remove('is-empty');
      } else {
        galleryRoot.classList.add('is-empty');
      }
      galleryRoot.removeAttribute('aria-busy');
    };
    var showGalleryError = function () {
      galleryRoot.removeAttribute('aria-busy');
      galleryRoot.classList.add('is-error');
      if (galleryError) {
        galleryError.hidden = false;
      }
      if (galleryMore) {
        galleryMore.hidden = true;
      }
    };
    if (galleryMore) {
      galleryMore.addEventListener('click', function () {
        var total = galleryLightboxItems.length;
        var prev = galleryShown;
        if (prev >= total) {
          return;
        }
        var next = Math.min(total, prev + galleryStep());
        galleryShown = next;
        revealGalleryItems(prev, next);
        syncGallery();
        if (next >= total) {
          var items = galleryGrid ? galleryGrid.children : [];
          var firstNew = items[prev] ? items[prev].querySelector('.gallery-photo__zoom') : null;
          if (firstNew && typeof firstNew.focus === 'function') {
            try {
              firstNew.focus({ preventScroll: true });
            } catch (e) {
              firstNew.focus();
            }
          }
        }
      });
    }
    var onGalleryResize = function () {
      syncGallery();
    };
    if (galleryMqWide) {
      if (galleryMqWide.addEventListener) {
        galleryMqWide.addEventListener('change', onGalleryResize);
      } else if (galleryMqWide.addListener) {
        galleryMqWide.addListener(onGalleryResize);
      }
    }
    if (galleryMqTablet) {
      if (galleryMqTablet.addEventListener) {
        galleryMqTablet.addEventListener('change', onGalleryResize);
      } else if (galleryMqTablet.addListener) {
        galleryMqTablet.addListener(onGalleryResize);
      }
    }
    if (window.fetch) {
      fetch('data/photos.json', { cache: 'no-cache' })
        .then(function (response) {
          if (!response.ok) {
            throw new Error('HTTP ' + response.status);
          }
          return response.json();
        })
        .then(renderGallery)
        .catch(showGalleryError);
    } else {
      showGalleryError();
    }
  }


  /* ---------- Уведомление о файлах cookie ---------- */
  var cookieBanner = document.querySelector('[data-cookie-banner]');
  if (cookieBanner) {
    var COOKIE_NOTICE_KEY = 'adrenalin_cookie_notice_v1';
    var cookieNoticeSeen = null;
    try {
      cookieNoticeSeen = window.localStorage.getItem(COOKIE_NOTICE_KEY);
    } catch (e) {
      cookieNoticeSeen = null;
    }
    if (cookieNoticeSeen !== '1') {
      cookieBanner.removeAttribute('hidden');
    }
    var cookieDismiss = function () {
      try {
        window.localStorage.setItem(COOKIE_NOTICE_KEY, '1');
      } catch (e) {
        /* приватный режим или localStorage недоступен — просто закроем на эту страницу */
      }
      var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      var hideBanner = function () {
        cookieBanner.setAttribute('hidden', '');
        cookieBanner.classList.remove('is-leaving');
      };
      if (reduced) {
        hideBanner();
      } else {
        cookieBanner.classList.add('is-leaving');
        window.setTimeout(hideBanner, 220);
      }
    };
    var cookieButtons = cookieBanner.querySelectorAll('[data-cookie-ok], [data-cookie-close]');
    Array.prototype.forEach.call(cookieButtons, function (btn) {
      btn.addEventListener('click', cookieDismiss);
    });
  }

})();
