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
    var total = slides.length;
    var current = Math.max(0, slides.findIndex(function (s) { return s.classList.contains('is-active'); }));
    var timer = null;
    var DELAY = 6000;
    var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var paused = false;
    var dots = [];

    function captionOf(slide) {
      var cap = slide.querySelector('.hero-slide__cap');
      return (slide.getAttribute('data-caption') || (cap ? cap.textContent.trim() : '')).trim();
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
      if (reduced || paused || document.hidden || total < 2) {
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

    slider.addEventListener('keydown', function (event) {
      if (event.key === 'ArrowLeft') {
        prev(true);
      } else if (event.key === 'ArrowRight') {
        next(true);
      }
    });

    /* Пауза при наведении и фокусе */
    slider.addEventListener('pointerenter', function () {
      paused = true;
      stopAutoplay();
    });

    slider.addEventListener('pointerleave', function () {
      paused = false;
      startAutoplay();
    });

    slider.addEventListener('focusin', function () {
      paused = true;
      stopAutoplay();
    });

    slider.addEventListener('focusout', function () {
      paused = false;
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
    startAutoplay();
  }
})();
