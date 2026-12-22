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

  /* ---------- Фото-слайдер главного экрана ---------- */
  var slider = document.querySelector('[data-slider]');

  if (slider) {
    var viewport = slider.querySelector('[data-slider-viewport]');
    var slides = Array.prototype.slice.call(slider.querySelectorAll('.hero-slide'));
    var dotsBox = slider.querySelector('.slider__dots');
    var counter = slider.querySelector('[data-slider-counter]');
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

    function captionOf(slide) {
      return (slide.getAttribute('data-caption') || '').trim();
    }

    function render() {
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
      if (counter) {
        counter.textContent = (current + 1) + ' / ' + total;
      }
    }

    function goTo(index, manual) {
      current = ((index % total) + total) % total;
      render();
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
  }

  /* ---------- Лайтбокс фото блока «О клубе» ---------- */
  var lightbox = document.querySelector('[data-lightbox]');
  var lbItems = Array.prototype.slice.call(document.querySelectorAll('.about__gallery .about-photo'));

  if (lightbox && lbItems.length) {
    var lbImg = lightbox.querySelector('[data-lightbox-img]');
    var lbCap = lightbox.querySelector('[data-lightbox-cap]');
    var lbCounter = lightbox.querySelector('[data-lightbox-counter]');
    var lbClose = lightbox.querySelector('[data-lightbox-close]');
    var lbPrev = lightbox.querySelector('[data-lightbox-prev]');
    var lbNext = lightbox.querySelector('[data-lightbox-next]');
    var lbIndex = 0;
    var lbOpener = null;
    var lbTotal = lbItems.length;

    var renderLightbox = function (index) {
      lbIndex = ((index % lbTotal) + lbTotal) % lbTotal;
      var item = lbItems[lbIndex];
      var img = item.querySelector('img');
      var cap = item.querySelector('figcaption');
      if (img) {
        lbImg.src = img.currentSrc || img.src;
        lbImg.alt = img.alt || '';
      }
      lbCap.textContent = cap ? cap.textContent.replace(/\s+/g, ' ').trim() : '';
      lbCounter.textContent = (lbIndex + 1) + ' / ' + lbTotal;
    };

    var openLightbox = function (index, opener) {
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

    lbItems.forEach(function (item, index) {
      var zoomBtn = item.querySelector('[data-lightbox-open]');
      if (zoomBtn) {
        zoomBtn.addEventListener('click', function () {
          openLightbox(index, zoomBtn);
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
})();
