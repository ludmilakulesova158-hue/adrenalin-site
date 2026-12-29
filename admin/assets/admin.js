(function () {
  'use strict';

  var boot = window.__ADMIN__;
  if (!boot) { return; }

  var csrf = boot.csrf || '';
  var me = boot.user || {};
  var limits = boot.limits || { cards: 12, features: 30 };
  var siteUrl = boot.siteUrl || '../';
  var doc = null;
  var savedDoc = null;
  var hash = boot.hash || '';
  var baseline = '';
  var backups = boot.backups || [];
  var historyRows = boot.history || [];
  var users = boot.users || [];
  var photoDoc = boot.photoDoc ? normalizePhotos(boot.photoDoc) : null;
  var photoHash = boot.photoHash || '';
  var photoProblem = boot.photoProblem || null;
  var photoBackups = boot.photoBackups || [];
  var photoMaxItems = (boot.limits && boot.limits.photos) || 60;
  var photoMaxBytes = (boot.limits && boot.limits.photoMaxBytes) || 20971520;
  var photoMaxAlt = (boot.limits && boot.limits.photoMaxAlt) || 200;
  var siteRoot = boot.siteRoot || '../';
  var editorBlocked = false;
  var busy = false;
  var currentTab = 'prices';
  var allowLeave = false;

  var THEMES = { sun: 'жёлтая', navy: 'тёмно-синяя', sky: 'голубая' };
  var THEME_ORDER = ['sun', 'navy', 'sky'];
  var ACTION_LABELS = {
    save: 'Сохранение цен',
    restore: 'Восстановление версии',
    setup: 'Первый запуск',
    password: 'Смена пароля',
    user_add: 'Новый пользователь',
    user_update: 'Изменение пользователя',
    user_delete: 'Удаление пользователя',
    photo_add: 'Добавление фото',
    photo_replace: 'Замена фото',
    photo_update: 'Изменение фото',
    photo_move: 'Порядок фото',
    photo_delete: 'Удаление фото',
    photo_restore: 'Восстановление фото'
  };

  /* ------------------------------------------------------------------ utils */

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function esc(value) {
    return String(value === null || value === undefined ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function clone(obj) { return JSON.parse(JSON.stringify(obj)); }

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function fmtDateTime(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) { return String(iso || ''); }
    return pad2(d.getDate()) + '.' + pad2(d.getMonth() + 1) + '.' + d.getFullYear() + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  function fmtTime(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) { return ''; }
    return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  function fmtSize(bytes) {
    if (bytes < 1024) { return bytes + ' Б'; }
    return (bytes / 1024).toFixed(1).replace('.', ',') + ' КБ';
  }

  function fmtNumber(n) {
    return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00A0');
  }

  function uid() {
    return 'card-' + Date.now().toString(36) + '-' + Math.floor(Math.random() * 46656).toString(36);
  }

  function normalizeDoc(d) {
    if (!d || typeof d !== 'object') { return null; }
    var items = Array.isArray(d.items) ? d.items : [];
    return {
      currency: typeof d.currency === 'string' && d.currency ? d.currency : '\u20BD',
      items: items.map(function (it, i) {
        it = it && typeof it === 'object' ? it : {};
        var price = Number(it.price);
        var pct = Number(it.discountPercent);
        return {
          id: typeof it.id === 'string' && it.id ? it.id : 'card-' + (i + 1),
          title: String(it.title === null || it.title === undefined ? '' : it.title),
          condition: String(it.condition === null || it.condition === undefined ? '' : it.condition),
          price: isFinite(price) ? price : 0,
          unit: String(it.unit === null || it.unit === undefined ? '' : it.unit),
          discountPercent: isFinite(pct) ? pct : 0,
          discountLabel: String(it.discountLabel === null || it.discountLabel === undefined ? '' : it.discountLabel),
          theme: it.theme === 'navy' || it.theme === 'sky' ? it.theme : 'sun',
          features: Array.isArray(it.features) ? it.features.map(function (f) { return String(f === null || f === undefined ? '' : f); }) : []
        };
      })
    };
  }

  function normalizePhotos(d) {
    if (!d || typeof d !== 'object') { return null; }
    var items = Array.isArray(d.items) ? d.items : [];
    return {
      items: items.map(function (it, i) {
        it = it && typeof it === 'object' ? it : {};
        return {
          id: typeof it.id === 'string' && it.id ? it.id : 'photo-' + (i + 1),
          file: String(it.file === null || it.file === undefined ? '' : it.file),
          width: Number(it.width) || 0,
          height: Number(it.height) || 0,
          alt: String(it.alt === null || it.alt === undefined ? '' : it.alt),
          wide: !!it.wide
        };
      })
    };
  }

  function serialize() {
    return {
      currency: String(doc.currency || '').trim(),
      items: doc.items.map(function (it) {
        var pct = Number(it.discountPercent);
        if (!isFinite(pct)) { pct = 0; }
        var price = Number(it.price);
        if (!isFinite(price)) { price = 0; }
        return {
          id: it.id,
          title: String(it.title || '').trim(),
          condition: String(it.condition || '').trim(),
          price: price,
          unit: String(it.unit || '').trim(),
          discountPercent: pct,
          discountLabel: pct > 0 ? String(it.discountLabel || '').trim() : '',
          theme: it.theme,
          features: it.features.map(function (f) { return String(f || '').trim(); })
        };
      })
    };
  }

  function validateClient(payload) {
    var errors = [];
    var cur = payload.currency;
    if (!cur) { errors.push('Укажите валюту (например, ₽).'); }
    else if (cur.length > 8) { errors.push('Валюта: не длиннее 8 символов.'); }
    if (!payload.items.length) { errors.push('Нужна хотя бы одна карточка.'); }
    if (payload.items.length > limits.cards) { errors.push('Слишком много карточек: максимум ' + limits.cards + '.'); }
    payload.items.forEach(function (it, i) {
      var n = i + 1;
      if (!it.title) { errors.push('Карточка ' + n + ': укажите название.'); }
      else if (it.title.length > 80) { errors.push('Карточка ' + n + ': название длиннее 80 символов.'); }
      if (it.condition.length > 60) { errors.push('Карточка ' + n + ': условие длиннее 60 символов.'); }
      if (it.unit.length > 40) { errors.push('Карточка ' + n + ': подпись к цене длиннее 40 символов.'); }
      if (!(typeof it.price === 'number' && isFinite(it.price) && it.price > 0)) { errors.push('Карточка ' + n + ': укажите цену числом больше 0.'); }
      else if (it.price > 10000000) { errors.push('Карточка ' + n + ': слишком большая цена (максимум 10 000 000).'); }
      var pct = it.discountPercent;
      if (!(typeof pct === 'number' && isFinite(pct) && Math.floor(pct) === pct && pct >= 0 && pct <= 99)) {
        errors.push('Карточка ' + n + ': скидка должна быть целым числом от 0 до 99%.');
      } else if (pct > 0 && it.discountLabel.length > 80) {
        errors.push('Карточка ' + n + ': подпись скидки длиннее 80 символов.');
      }
      if (it.features.length > limits.features) { errors.push('Карточка ' + n + ': пунктов списка больше ' + limits.features + '.'); }
      it.features.forEach(function (f, fi) {
        if (!f) { errors.push('Карточка ' + n + ', пункт ' + (fi + 1) + ': пустой текст — заполните или удалите его.'); }
        else if (f.length > 400) { errors.push('Карточка ' + n + ', пункт ' + (fi + 1) + ': текст длиннее 400 символов.'); }
      });
    });
    return errors;
  }

  /* -------------------------------------------------------------------- api */

  function parseResponse(r) {
    return r.text().then(function (t) {
      var d;
      try { d = JSON.parse(t); } catch (e) {
        d = { ok: false, error: 'server', message: 'Сервер вернул неожиданный ответ (код ' + r.status + '). Попробуйте ещё раз или обратитесь к разработчику.' };
      }
      d._status = r.status;
      return d;
    });
  }

  function apiPost(action, payload) {
    return fetch('index.php?action=' + encodeURIComponent(action), {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json', 'X-CSRF-Token': csrf },
      body: JSON.stringify(payload || {})
    }).then(parseResponse);
  }

  function apiGet(action) {
    return fetch('index.php?action=' + encodeURIComponent(action), {
      credentials: 'same-origin',
      headers: { 'Accept': 'application/json' }
    }).then(parseResponse);
  }

  function apiUploadPhoto(formData) {
    return fetch('index.php?action=photo_upload', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Accept': 'application/json', 'X-CSRF-Token': csrf },
      body: formData
    }).then(parseResponse);
  }

  /* ---------------------------------------------------------------- dialogs */

  function showDialog(opts) {
    return new Promise(function (resolve) {
      var dlg = $('#dlg');
      var title = $('#dlg-title');
      var body = $('#dlg-body');
      var actions = $('#dlg-actions');
      title.textContent = opts.title || '';
      body.innerHTML = '';
      actions.innerHTML = '';
      if (opts.body) { body.appendChild(opts.body); }
      var settled = false;
      var finish = function (value) {
        if (settled) { return; }
        settled = true;
        dlg.removeEventListener('close', onClose);
        if (dlg.open) { dlg.close(); }
        resolve(value);
      };
      var onClose = function () { finish(opts.closeValue === undefined ? null : opts.closeValue); };
      (opts.actions || []).forEach(function (a) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'btn ' + (a.cls || 'btn--ghost');
        b.textContent = a.label;
        b.addEventListener('click', function (e) {
          if (a.onClick) { a.onClick(e, finish); } else { finish(a.value); }
        });
        actions.appendChild(b);
      });
      dlg.addEventListener('close', onClose);
      if (!dlg.open) { dlg.showModal(); }
      var first = body.querySelector('input, textarea, select') || actions.querySelector('button');
      if (first) { setTimeout(function () { try { first.focus(); } catch (e) {} }, 30); }
    });
  }

  function makeText(tag, cls, text) {
    var el = document.createElement(tag);
    if (cls) { el.className = cls; }
    el.textContent = text;
    return el;
  }

  function confirmDialog(title, text, okLabel, danger) {
    var body = makeText('p', 'dlg__text', text);
    return showDialog({
      title: title,
      body: body,
      closeValue: false,
      actions: [
        { label: 'Отмена', value: false, cls: 'btn--ghost' },
        { label: okLabel || 'Подтвердить', value: true, cls: danger ? 'btn--danger' : 'btn--primary' }
      ]
    }).then(function (v) { return v === true; });
  }

  function messageDialog(title, lines, okLabel) {
    var wrap = document.createElement('div');
    if (Array.isArray(lines) && lines.length > 1) {
      var ul = document.createElement('ul');
      ul.className = 'dlg__list';
      lines.forEach(function (line) { ul.appendChild(makeText('li', '', line)); });
      wrap.appendChild(ul);
    } else {
      wrap.appendChild(makeText('p', 'dlg__text', Array.isArray(lines) ? (lines[0] || '') : String(lines || '')));
    }
    return showDialog({
      title: title,
      body: wrap,
      closeValue: true,
      actions: [{ label: okLabel || 'Понятно', value: true, cls: 'btn--primary' }]
    });
  }

  function toast(message, type) {
    var box = $('#toasts');
    if (!box) { return; }
    var el = document.createElement('div');
    el.className = 'toast' + (type === 'error' ? ' toast--error' : type === 'ok' ? ' toast--ok' : '');
    el.setAttribute('role', type === 'error' ? 'alert' : 'status');
    el.textContent = message;
    box.appendChild(el);
    setTimeout(function () {
      el.classList.add('is-out');
      setTimeout(function () { if (el.parentNode) { el.parentNode.removeChild(el); } }, 320);
    }, type === 'error' ? 6500 : 4500);
  }

  function reloadPage() {
    allowLeave = true;
    window.location.reload();
  }

  function handleApiError(res) {
    if (!res) { return; }
    if (res.error === 'auth') {
      var b = makeText('p', 'dlg__text', res.message || 'Сессия истекла. Войдите снова.');
      showDialog({
        title: 'Нужно войти заново',
        body: b,
        closeValue: null,
        actions: [{ label: 'Войти снова', cls: 'btn--primary', onClick: reloadPage }]
      });
      return;
    }
    if (res.error === 'csrf') {
      messageDialog('Сессия устарела', [res.message || 'Обновите страницу и повторите действие.'], 'Обновить страницу')
        .then(reloadPage);
      return;
    }
    if (res.error === 'conflict') {
      var isPhotos = res.target === 'photos';
      var wrap = document.createElement('div');
      wrap.appendChild(makeText('p', 'dlg__text', res.message || (isPhotos ? 'Файл фото уже изменился.' : 'Файл цен уже изменился.')));
      wrap.appendChild(makeText('p', 'dlg__text dlg__text--muted', isPhotos
        ? 'Обновите страницу, чтобы загрузить свежие данные, и повторите действие.'
        : 'Несохранённые правки в этой вкладке не запишутся. Если они важны — скопируйте текст себе перед обновлением.'));
      showDialog({
        title: isPhotos ? 'Фото уже изменились' : 'Цены уже изменились',
        body: wrap,
        closeValue: null,
        actions: [
          { label: 'Закрыть', value: null, cls: 'btn--ghost' },
          { label: 'Обновить страницу', cls: 'btn--primary', onClick: reloadPage }
        ]
      });
      return;
    }
    if (res.error === 'validation' && Array.isArray(res.errors) && res.errors.length) {
      messageDialog('Проверьте поля', res.errors);
      return;
    }
    toast(res.message || 'Не удалось выполнить действие.', 'error');
  }

  function networkError() {
    toast('Нет связи с сервером. Проверьте подключение к интернету и попробуйте ещё раз.', 'error');
  }

  /* -------------------------------------------------------------- dirty/busy */

  function isDirty() {
    if (editorBlocked || !doc) { return false; }
    return JSON.stringify(serialize()) !== baseline;
  }

  function setBusy(value) {
    busy = !!value;
    document.body.classList.toggle('is-busy', busy);
    refreshDirty();
  }

  function refreshDirty() {
    var saveBtn = $('#save-btn');
    var revertBtn = $('#revert-btn');
    var status = $('#save-status');
    var dirty = isDirty();
    if (saveBtn) { saveBtn.disabled = busy || editorBlocked || !dirty; }
    if (revertBtn) { revertBtn.disabled = busy || editorBlocked || !dirty; }
    if (status) {
      if (editorBlocked) { status.textContent = 'Файл цен повреждён — сохранение недоступно'; }
      else if (busy) { status.textContent = 'Сохраняем…'; }
      else if (dirty) { status.textContent = 'Есть несохранённые изменения'; }
      else { status.textContent = 'Изменений нет'; }
    }
    document.documentElement.classList.toggle('is-dirty', dirty);
  }

  /* ------------------------------------------------------------- card render */

  function finalPrice(price, pct) {
    var p = Number(price);
    var d = Number(pct);
    if (!isFinite(p) || p <= 0) { return 0; }
    if (!isFinite(d) || d <= 0) { return Math.round(p); }
    if (d > 99) { d = 99; }
    return Math.round(p * (100 - d) / 100);
  }

  function cardPreviewText(it) {
    var cur = String(doc.currency || '').trim();
    var p = Number(it.price);
    if (!isFinite(p) || p <= 0) { return 'Укажите цену — здесь появится подсказка, как это будет на сайте.'; }
    var d = Number(it.discountPercent);
    var unit = String(it.unit || '').trim();
    if (isFinite(d) && d > 0) {
      return 'На сайте: ' + fmtNumber(finalPrice(p, d)) + '\u00A0' + cur + (unit ? ' ' + unit : '') +
        ' · рядом перечёркнуто ' + fmtNumber(p) + '\u00A0' + cur +
        ' · бейдж: «Скидка ' + Math.round(d) + '%' + (String(it.discountLabel || '').trim() ? ' ' + String(it.discountLabel).trim() : '') + '»';
    }
    return 'На сайте: ' + fmtNumber(p) + '\u00A0' + cur + (unit ? ' ' + unit : '') + ' · без скидки';
  }

  function cardSummaryText(it) {
    var cur = String(doc.currency || '').trim();
    var p = Number(it.price);
    if (!isFinite(p) || p <= 0) { return 'Цена не указана'; }
    var d = Number(it.discountPercent);
    var unit = String(it.unit || '').trim();
    var text = fmtNumber((isFinite(d) && d > 0) ? finalPrice(p, d) : p) + '\u00A0' + cur;
    if (unit) { text += ' ' + unit; }
    if (isFinite(d) && d > 0) { text += ' · −' + Math.round(d) + '%'; }
    return text;
  }

  function autoGrow(el) {
    if (!el) { return; }
    el.style.height = 'auto';
    el.style.height = Math.max(44, el.scrollHeight + 2) + 'px';
  }

  function featureHtml(it, i, f, fi) {
    var canUp = fi > 0;
    var canDown = fi < it.features.length - 1;
    return '<div class="ed-feature" data-f="' + fi + '">' +
      '<textarea class="input ed-feature__text" rows="1" data-field="feature" aria-label="Пункт ' + (fi + 1) + '" maxlength="400">' + esc(f) + '</textarea>' +
      '<div class="ed-feature__tools">' +
        '<button type="button" class="iconbtn" data-fmove="-1" aria-label="Переместить пункт выше" title="Выше"' + (canUp ? '' : ' disabled') + '>↑</button>' +
        '<button type="button" class="iconbtn" data-fmove="1" aria-label="Переместить пункт ниже" title="Ниже"' + (canDown ? '' : ' disabled') + '>↓</button>' +
        '<button type="button" class="iconbtn iconbtn--danger" data-fdel aria-label="Удалить пункт ' + (fi + 1) + '" title="Удалить пункт">✕</button>' +
      '</div>' +
    '</div>';
  }

  function cardHtml(it, i) {
    var total = doc.items.length;
    var pct = Number(it.discountPercent);
    var hasPct = isFinite(pct) && pct > 0;
    var pctVal = isFinite(pct) ? pct : 0;
    var priceVal = isFinite(Number(it.price)) ? Number(it.price) : 0;
    var themeOpts = THEME_ORDER.map(function (t) {
      return '<option value="' + t + '"' + (it.theme === t ? ' selected' : '') + '>' + esc({ sun: 'Жёлтая', navy: 'Тёмно-синяя', sky: 'Голубая' }[t]) + '</option>';
    }).join('');
    var features = it.features.map(function (f, fi) { return featureHtml(it, i, f, fi); }).join('');
    var addDisabled = it.features.length >= limits.features;

    return '<article class="ed-card" data-i="' + i + '" aria-label="Карточка ' + (i + 1) + '">' +
      '<header class="ed-card__head">' +
        '<div class="ed-card__name"><span class="ed-swatch ed-swatch--' + it.theme + '" data-swatch aria-hidden="true"></span><span>Карточка ' + (i + 1) + '</span></div>' +
        '<div class="ed-card__summary" data-summary>' + esc(cardSummaryText(it)) + '</div>' +
        '<div class="ed-card__tools">' +
          '<button type="button" class="iconbtn" data-move="-1" aria-label="Переместить карточку выше" title="Выше карточку"' + (i === 0 ? ' disabled' : '') + '>↑</button>' +
          '<button type="button" class="iconbtn" data-move="1" aria-label="Переместить карточку ниже" title="Ниже карточку"' + (i === total - 1 ? ' disabled' : '') + '>↓</button>' +
          '<button type="button" class="iconbtn iconbtn--danger" data-del-card aria-label="Удалить карточку ' + (i + 1) + '" title="Удалить карточку">✕</button>' +
        '</div>' +
      '</header>' +
      '<div class="ed-row">' +
        '<label class="field field--wide">' +
          '<span class="field__label">Название</span>' +
          '<input class="input" type="text" data-field="title" maxlength="80" value="' + esc(it.title) + '" placeholder="Например, На площадке" autocomplete="off">' +
        '</label>' +
        '<label class="field">' +
          '<span class="field__label">Условие</span>' +
          '<input class="input" type="text" data-field="condition" maxlength="60" value="' + esc(it.condition) + '" placeholder="от 8 человек" autocomplete="off">' +
        '</label>' +
        '<label class="field field--theme">' +
          '<span class="field__label">Цвет карточки</span>' +
          '<select class="input" data-field="theme">' + themeOpts + '</select>' +
        '</label>' +
      '</div>' +
      '<div class="ed-row">' +
        '<label class="field field--price">' +
          '<span class="field__label">Цена, ₽</span>' +
          '<input class="input" type="number" inputmode="numeric" min="1" step="1" data-field="price" value="' + esc(priceVal > 0 ? priceVal : '') + '" placeholder="1300">' +
        '</label>' +
        '<label class="field field--unit">' +
          '<span class="field__label">Единица</span>' +
          '<input class="input" type="text" data-field="unit" maxlength="40" value="' + esc(it.unit) + '" list="units-list" placeholder="с игрока" autocomplete="off">' +
        '</label>' +
        '<label class="field field--pct">' +
          '<span class="field__label">Скидка, %</span>' +
          '<input class="input" type="number" inputmode="numeric" min="0" max="99" step="1" data-field="discountPercent" value="' + esc(pctVal > 0 ? pctVal : '') + '" placeholder="0">' +
        '</label>' +
        '<label class="field field--label">' +
          '<span class="field__label">Подпись скидки</span>' +
          '<input class="input" type="text" data-field="discountLabel" maxlength="80" value="' + esc(it.discountLabel) + '" placeholder="' + (hasPct ? 'до конца марта' : 'Сначала укажите скидку') + '"' + (hasPct ? '' : ' disabled') + ' autocomplete="off">' +
        '</label>' +
      '</div>' +
      '<p class="ed-preview" data-preview>' + esc(cardPreviewText(it)) + '</p>' +
      '<div class="ed-features">' +
        '<div class="ed-features__head">' +
          '<span class="field__label">В стоимость входит</span>' +
          '<span class="ed-features__count">' + it.features.length + ' из ' + limits.features + '</span>' +
        '</div>' +
        '<div class="ed-features__list" data-features>' + features + '</div>' +
        '<button type="button" class="btn btn--soft btn--sm" data-add-feature' + (addDisabled ? ' disabled' : '') + '>+ Добавить пункт</button>' +
      '</div>' +
    '</article>';
  }

  function refreshSummary(card, it) {
    var s = $('[data-summary]', card);
    var p = $('[data-preview]', card);
    if (s) { s.textContent = cardSummaryText(it); }
    if (p) { p.textContent = cardPreviewText(it); }
  }

  function renderCards(focusSel) {
    var box = $('#cards');
    if (!box) { return; }
    if (!doc) { box.innerHTML = ''; return; }
    box.innerHTML = doc.items.map(function (it, i) { return cardHtml(it, i); }).join('');
    $all('.ed-feature__text', box).forEach(autoGrow);
    var addBtn = $('#add-card');
    var note = $('#cards-limit');
    if (addBtn) { addBtn.disabled = doc.items.length >= limits.cards; }
    if (note) { note.textContent = 'Карточек: ' + doc.items.length + ' из ' + limits.cards + ' (максимум)'; }
    bindCards();
    if (focusSel) {
      var target = $(focusSel);
      if (target) {
        target.focus();
        if (target.scrollIntoView) { target.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
      }
    }
  }

  function bindCards() {
    $all('.ed-card', $('#cards')).forEach(function (card) {
      var i = Number(card.getAttribute('data-i'));
      var it = doc.items[i];

      $all('[data-field]', card).forEach(function (el) {
        var field = el.getAttribute('data-field');
        if (field === 'theme') {
          el.addEventListener('change', function () {
            it.theme = el.value;
            var sw = $('[data-swatch]', card);
            if (sw) { sw.className = 'ed-swatch ed-swatch--' + it.theme; }
            refreshDirty();
          });
          return;
        }
        el.addEventListener('input', function () {
          if (field === 'price') {
            it.price = el.value === '' ? 0 : Number(el.value);
            refreshSummary(card, it);
          } else if (field === 'discountPercent') {
            it.discountPercent = el.value === '' ? 0 : Number(el.value);
            var label = $('[data-field="discountLabel"]', card);
            var on = isFinite(it.discountPercent) && it.discountPercent > 0;
            if (label) {
              label.disabled = !on;
              label.placeholder = on ? 'до конца марта' : 'Сначала укажите скидку';
            }
            refreshSummary(card, it);
          } else if (field === 'discountLabel') {
            it.discountLabel = el.value;
            refreshSummary(card, it);
          } else {
            it[field] = el.value;
            if (field === 'unit' || field === 'title' || field === 'condition') { refreshSummary(card, it); }
          }
          refreshDirty();
        });
      });

      // перемещение / удаление карточки
      $all('[data-move]', card).forEach(function (btn) {
        if (btn.closest('.ed-feature')) { return; }
        btn.addEventListener('click', function () {
          var dir = Number(btn.getAttribute('data-move'));
          var to = i + dir;
          if (to < 0 || to >= doc.items.length) { return; }
          var tmp = doc.items[i];
          doc.items[i] = doc.items[to];
          doc.items[to] = tmp;
          renderCards('.ed-card[data-i="' + to + '"] [data-field="title"]');
          refreshDirty();
        });
      });

      var delBtn = $('[data-del-card]', card);
      if (delBtn) {
        delBtn.addEventListener('click', function () {
          if (doc.items.length <= 1) {
            toast('В блоке должна остаться хотя бы одна карточка.', 'error');
            return;
          }
          var name = String(it.title || '').trim() || ('Карточка ' + (i + 1));
          confirmDialog('Удалить карточку?', 'Карточка «' + name + '» будет удалена из списка. Если передумаете до сохранения — нажмите «Отменить правки».', 'Удалить', true)
            .then(function (ok) {
              if (!ok) { return; }
              doc.items.splice(i, 1);
              renderCards();
              refreshDirty();
            });
        });
      }

      var addFeat = $('[data-add-feature]', card);
      if (addFeat) {
        addFeat.addEventListener('click', function () {
          if (it.features.length >= limits.features) {
            toast('Больше ' + limits.features + ' пунктов в одной карточке нельзя.', 'error');
            return;
          }
          it.features.push('');
          renderCards('.ed-card[data-i="' + i + '"] .ed-feature[data-f="' + (it.features.length - 1) + '"] textarea');
          refreshDirty();
        });
      }

      $all('.ed-feature', card).forEach(function (row) {
        var fi = Number(row.getAttribute('data-f'));
        var ta = $('textarea', row);
        if (ta) {
          ta.addEventListener('input', function () {
            it.features[fi] = ta.value;
            autoGrow(ta);
            refreshDirty();
          });
        }
        $all('[data-fmove]', row).forEach(function (btn) {
          btn.addEventListener('click', function () {
            var dir = Number(btn.getAttribute('data-fmove'));
            var to = fi + dir;
            if (to < 0 || to >= it.features.length) { return; }
            var tmp = it.features[fi];
            it.features[fi] = it.features[to];
            it.features[to] = tmp;
            renderCards('.ed-card[data-i="' + i + '"] .ed-feature[data-f="' + to + '"] textarea');
            refreshDirty();
          });
        });
        var del = $('[data-fdel]', row);
        if (del) {
          del.addEventListener('click', function () {
            it.features.splice(fi, 1);
            renderCards('.ed-card[data-i="' + i + '"] [data-add-feature]');
            refreshDirty();
          });
        }
      });
    });
  }

  function addCard() {
    if (!doc || editorBlocked) { return; }
    if (doc.items.length >= limits.cards) {
      toast('Достигнут лимит: ' + limits.cards + ' карточек.', 'error');
      return;
    }
    var theme = THEME_ORDER[doc.items.length % THEME_ORDER.length];
    doc.items.push({
      id: uid(),
      title: '',
      condition: '',
      price: 0,
      unit: 'с игрока',
      discountPercent: 0,
      discountLabel: '',
      theme: theme,
      features: ['']
    });
    renderCards('#cards .ed-card:last-child [data-field="title"]');
    refreshDirty();
  }

  /* -------------------------------------------------------- previews / currency */

  function refreshAllPreviews() {
    if (!doc) { return; }
    $all('.ed-card', $('#cards')).forEach(function (card) {
      var i = Number(card.getAttribute('data-i'));
      if (doc.items[i]) { refreshSummary(card, doc.items[i]); }
    });
  }

  /* ---------------------------------------------------------- problem screens */

  function showProblem() {
    var wrap = document.createElement('div');
    wrap.className = 'problem';
    var title = makeText('h2', 'problem__title', 'Файл цен повреждён или недоступен для чтения');
    var text = makeText('p', 'problem__text', 'Админка не показывает редактор, чтобы случайно не затереть файл. Пока файл в таком состоянии, блок «Цены» на сайте может показывать сообщение об ошибке.');
    wrap.appendChild(title);
    wrap.appendChild(text);
    if (backups.length) {
      wrap.appendChild(makeText('p', 'problem__text', 'Верните одну из резервных копий — текущий файл перед этим тоже сохранится в бэкап:'));
      var list = document.createElement('div');
      list.className = 'problem__list';
      backups.slice(0, 8).forEach(function (b) {
        var row = document.createElement('div');
        row.className = 'problem__row';
        row.appendChild(makeText('span', 'problem__when', fmtDateTime(b.at) + ' · ' + fmtSize(b.size)));
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn btn--primary btn--sm';
        btn.setAttribute('data-restore', b.name);
        btn.textContent = 'Вернуть';
        row.appendChild(btn);
        list.appendChild(row);
      });
      wrap.appendChild(list);
    } else {
      wrap.appendChild(makeText('p', 'problem__text', 'Резервных копий пока нет. Загрузите исправленный файл prices.json на хостинг или обратитесь к разработчику.'));
    }
    var slot = $('#problem-slot');
    slot.innerHTML = '';
    slot.appendChild(wrap);
    var pane = $('#tab-prices');
    if (pane) { pane.classList.add('is-blocked'); }
    slot.addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('[data-restore]') : null;
      if (!btn) { return; }
      restoreBackup(btn.getAttribute('data-restore'));
    });
  }

  function showMissingNotice() {
    var slot = $('#problem-slot');
    if (!slot) { return; }
    slot.innerHTML = '<div class="alert alert--warn" role="status">Файл цен ещё не создан. Заполните карточку и нажмите «Сохранить» — файл появится автоматически.</div>';
  }

  /* ------------------------------------------------------------------- save */

  function save() {
    if (busy || editorBlocked || !doc) { return; }
    var payload = serialize();
    var errors = validateClient(payload);
    if (errors.length) {
      messageDialog('Проверьте поля', errors);
      return;
    }
    setBusy(true);
    apiPost('save', { baseHash: hash, data: payload }).then(function (res) {
      setBusy(false);
      if (!res.ok) { handleApiError(res); return; }
      doc = normalizeDoc(res.data) || doc;
      savedDoc = clone(doc);
      hash = res.hash;
      baseline = JSON.stringify(serialize());
      renderCards();
      refreshDirty();
      toast('Сохранено в ' + fmtTime(res.savedAt) + '. Обновите страницу сайта и проверьте — изменения уже там.', 'ok');
      refreshMeta();
    }).catch(function () { setBusy(false); networkError(); });
  }

  function revert() {
    if (busy || editorBlocked || !savedDoc) { return; }
    confirmDialog('Отменить правки?', 'Все несохранённые изменения вернутся к последней сохранённой версии.', 'Отменить правки', true)
      .then(function (ok) {
        if (!ok) { return; }
        doc = clone(savedDoc);
        var cur = $('#currency');
        if (cur) { cur.value = doc.currency; }
        renderCards();
        refreshDirty();
        toast('Правки отменены.');
      });
  }

  function refreshMeta() {
    return apiGet('meta').then(function (res) {
      if (!res.ok) { return; }
      backups = res.backups || [];
      photoBackups = res.photoBackups || [];
      historyRows = res.history || [];
      renderBackups();
      renderPhotoBackups();
      renderHistory();
    }).catch(function () { /* тихо: метаданные обновятся при следующем действии */ });
  }

  /* ---------------------------------------------------------------- restore */

  function restoreBackup(file) {
    var b = null;
    backups.forEach(function (row) { if (row.name === file) { b = row; } });
    if (!b) { toast('Резервная копия не найдена — обновите страницу.', 'error'); return; }
    if (busy) { return; }
    confirmDialog(
      'Вернуть версию?',
      'Цены будут заменены версией от ' + fmtDateTime(b.at) + '. Текущие цены перед этим сохранятся в бэкап.',
      'Вернуть',
      false
    ).then(function (ok) {
      if (!ok) { return; }
      setBusy(true);
      apiPost('restore', { file: file, baseHash: hash }).then(function (res) {
        setBusy(false);
        if (!res.ok) { handleApiError(res); return; }
        doc = normalizeDoc(res.data);
        savedDoc = clone(doc);
        hash = res.hash;
        baseline = JSON.stringify(serialize());
        var wasBlocked = editorBlocked;
        editorBlocked = false;
        var slot = $('#problem-slot');
        if (slot) { slot.innerHTML = ''; }
        var pane = $('#tab-prices');
        if (pane) { pane.classList.remove('is-blocked'); }
        var cur = $('#currency');
        if (cur) { cur.disabled = false; cur.value = doc.currency; }
        renderCards();
        refreshDirty();
        toast('Версия от ' + fmtDateTime(b.at) + ' восстановлена.', 'ok');
        refreshMeta();
        switchTab('prices');
      }).catch(function () { setBusy(false); networkError(); });
    });
  }

  /* ---------------------------------------------------------------- backups */

  function renderBackups() {
    var box = $('#backups-list');
    if (!box) { return; }
    if (!backups.length) {
      box.innerHTML = '<p class="empty">Резервных копий пока нет — они появятся после первого сохранения цен.</p>';
      return;
    }
    box.innerHTML = backups.map(function (b) {
      return '<div class="row">' +
        '<div class="row__main"><div class="row__title">' + esc(fmtDateTime(b.at)) + '</div>' +
        '<div class="row__sub">' + esc(fmtSize(b.size)) + ' · <span class="mono">' + esc(b.name) + '</span></div></div>' +
        '<div class="row__actions"><button type="button" class="btn btn--ghost btn--sm" data-restore="' + esc(b.name) + '">Вернуть</button></div>' +
      '</div>';
    }).join('');
  }

  function renderHistory() {
    var box = $('#history-list');
    if (!box) { return; }
    if (!historyRows.length) {
      box.innerHTML = '<p class="empty">Журнал пока пуст.</p>';
      return;
    }
    box.innerHTML = historyRows.map(function (h) {
      var who = h.name ? (h.name + (h.login ? ' (' + h.login + ')' : '')) : (h.login || '—');
      var label = ACTION_LABELS[h.action] || h.action || 'Событие';
      return '<div class="row row--compact">' +
        '<div class="row__main"><div class="row__title">' + esc(label) + (h.note ? ' — <span class="row__note">' + esc(h.note) + '</span>' : '') + '</div>' +
        '<div class="row__sub">' + esc(fmtDateTime(h.at)) + ' · ' + esc(who) + '</div></div>' +
      '</div>';
    }).join('');
  }

  /* ------------------------------------------------------------------ users */

  function roleLabel(role) { return role === 'admin' ? 'Администратор' : 'Редактор'; }

  function renderUsers() {
    var box = $('#users-list');
    if (!box) { return; }
    box.innerHTML = users.map(function (u) {
      var self = String(u.id) === String(me.id);
      var isAdmin = u.role === 'admin';
      return '<div class="row" data-user="' + esc(u.id) + '">' +
        '<div class="row__main">' +
          '<div class="row__title">' + esc(u.name) + (self ? ' <span class="pill pill--you">это вы</span>' : '') + '</div>' +
          '<div class="row__sub">Логин: <span class="mono">' + esc(u.login) + '</span> · <span class="pill pill--' + (isAdmin ? 'admin' : 'editor') + '">' + roleLabel(u.role) + '</span>' +
          (u.created_at ? ' · создан ' + esc(fmtDateTime(u.created_at)) : '') + '</div>' +
        '</div>' +
        '<div class="row__actions">' +
          '<button type="button" class="btn btn--ghost btn--sm" data-user-pass="' + esc(u.id) + '">Сбросить пароль</button>' +
          '<button type="button" class="btn btn--ghost btn--sm" data-user-role="' + esc(u.id) + '" data-role="' + (isAdmin ? 'editor' : 'admin') + '">' + (isAdmin ? 'Сделать редактором' : 'Сделать администратором') + '</button>' +
          (self ? '' : '<button type="button" class="btn btn--danger-ghost btn--sm" data-user-del="' + esc(u.id) + '">Удалить</button>') +
        '</div>' +
      '</div>';
    }).join('');
  }

  function findUser(id) {
    var found = null;
    users.forEach(function (u) { if (String(u.id) === String(id)) { found = u; } });
    return found;
  }

  function openSelfPasswordDialog() {
    var form = document.createElement('form');
    form.className = 'dlg__form';
    form.noValidate = true;
    form.innerHTML =
      '<label class="field"><span class="field__label">Текущий пароль</span>' +
      '<input class="input" type="password" name="current" autocomplete="current-password" required></label>' +
      '<label class="field"><span class="field__label">Новый пароль</span>' +
      '<input class="input" type="password" name="password" autocomplete="new-password" minlength="8" required>' +
      '<span class="field__hint">Не короче 8 символов.</span></label>' +
      '<label class="field"><span class="field__label">Новый пароль ещё раз</span>' +
      '<input class="input" type="password" name="password2" autocomplete="new-password" minlength="8" required></label>' +
      '<p class="dlg__error" data-err role="alert" hidden></p>';
    form.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && e.target && e.target.tagName === 'INPUT') {
        e.preventDefault();
        var primary = $('#dlg-actions .btn--primary');
        if (primary) { primary.click(); }
      }
    });

    showDialog({
      title: 'Сменить пароль',
      body: form,
      closeValue: false,
      actions: [
        { label: 'Отмена', value: false, cls: 'btn--ghost' },
        { label: 'Сменить пароль', cls: 'btn--primary', onClick: function (e, finish) {
            var err = form.querySelector('[data-err]');
            var showErr = function (msg) { err.textContent = msg; err.hidden = false; };
            err.hidden = true;
            var cur = form.elements.current.value;
            var p1 = form.elements.password.value;
            var p2 = form.elements.password2.value;
            if (!cur) { showErr('Введите текущий пароль.'); return; }
            if (p1.length < 8) { showErr('Новый пароль должен быть не короче 8 символов.'); return; }
            if (p1 !== p2) { showErr('Новые пароли не совпадают.'); return; }
            if (p1 === cur) { showErr('Новый пароль совпадает с текущим — придумайте другой.'); return; }
            apiPost('change_password', { current: cur, password: p1 }).then(function (res) {
              if (res.ok) {
                toast('Пароль изменён. Используйте новый пароль при следующем входе.', 'ok');
                refreshMeta();
                finish(true);
              } else if (res.error === 'auth' || res.error === 'csrf') {
                finish(false);
                handleApiError(res);
              } else {
                showErr(res.message || 'Не удалось сменить пароль.');
              }
            }).catch(function () { showErr('Нет связи с сервером. Проверьте интернет и попробуйте ещё раз.'); });
          } }
      ]
    });
  }

  function openUserPasswordDialog(target) {
    var form = document.createElement('form');
    form.className = 'dlg__form';
    form.noValidate = true;
    form.innerHTML =
      '<p class="dlg__text">Новый пароль для <strong>' + esc(target.name) + '</strong> (логин <span class="mono">' + esc(target.login) + '</span>).</p>' +
      '<label class="field"><span class="field__label">Новый пароль</span>' +
      '<input class="input" type="password" name="p1" autocomplete="new-password" minlength="8" required>' +
      '<span class="field__hint">Не короче 8 символов. Передайте пароль сотруднику лично.</span></label>' +
      '<label class="field"><span class="field__label">Пароль ещё раз</span>' +
      '<input class="input" type="password" name="p2" autocomplete="new-password" minlength="8" required></label>' +
      '<p class="dlg__error" data-err role="alert" hidden></p>';
    form.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && e.target && e.target.tagName === 'INPUT') {
        e.preventDefault();
        var primary = $('#dlg-actions .btn--primary');
        if (primary) { primary.click(); }
      }
    });

    showDialog({
      title: 'Сбросить пароль',
      body: form,
      closeValue: false,
      actions: [
        { label: 'Отмена', value: false, cls: 'btn--ghost' },
        { label: 'Сохранить пароль', cls: 'btn--primary', onClick: function (e, finish) {
            var err = form.querySelector('[data-err]');
            var showErr = function (msg) { err.textContent = msg; err.hidden = false; };
            err.hidden = true;
            var p1 = form.elements.p1.value;
            var p2 = form.elements.p2.value;
            if (p1.length < 8) { showErr('Пароль должен быть не короче 8 символов.'); return; }
            if (p1 !== p2) { showErr('Пароли не совпадают.'); return; }
            apiPost('user_update', { id: target.id, password: p1 }).then(function (res) {
              if (res.ok) {
                users = res.users || users;
                renderUsers();
                refreshMeta();
                toast('Пароль для «' + target.name + '» изменён.', 'ok');
                finish(true);
              } else if (res.error === 'auth' || res.error === 'csrf' || res.error === 'conflict') {
                finish(false);
                handleApiError(res);
              } else {
                showErr(res.message || 'Не удалось сохранить пароль.');
              }
            }).catch(function () { showErr('Нет связи с сервером. Проверьте интернет и попробуйте ещё раз.'); });
          } }
      ]
    });
  }

  function bindUsersEvents() {
    var list = $('#users-list');
    if (list) {
      list.addEventListener('click', function (e) {
        var t = e.target;
        var btn = t.closest ? t.closest('button') : null;
        if (!btn) { return; }
        var passId = btn.getAttribute('data-user-pass');
        var roleId = btn.getAttribute('data-user-role');
        var delId = btn.getAttribute('data-user-del');
        if (passId) {
          var u = findUser(passId);
          if (u) { openUserPasswordDialog(u); }
          return;
        }
        if (roleId) {
          var u2 = findUser(roleId);
          if (!u2) { return; }
          var newRole = btn.getAttribute('data-role');
          apiPost('user_update', { id: roleId, role: newRole }).then(function (res) {
            if (!res.ok) { handleApiError(res); return; }
            users = res.users || users;
            renderUsers();
            refreshMeta();
            toast('Роль пользователя «' + u2.name + '» изменена: ' + roleLabel(newRole).toLowerCase() + '.', 'ok');
          }).catch(networkError);
          return;
        }
        if (delId) {
          var u3 = findUser(delId);
          if (!u3) { return; }
          confirmDialog('Удалить пользователя?', 'Учётная запись «' + u3.name + '» (логин ' + u3.login + ') будет удалена. Войти под ней больше не получится.', 'Удалить', true)
            .then(function (ok) {
              if (!ok) { return; }
              apiPost('user_delete', { id: delId }).then(function (res) {
                if (!res.ok) { handleApiError(res); return; }
                users = res.users || users;
                renderUsers();
                refreshMeta();
                toast('Пользователь «' + u3.name + '» удалён.', 'ok');
              }).catch(networkError);
            });
        }
      });
    }

    var addForm = $('#user-add-form');
    if (addForm) {
      addForm.addEventListener('submit', function (e) {
        e.preventDefault();
        var fd = new FormData(addForm);
        var payload = {
          name: String(fd.get('name') || '').trim(),
          login: String(fd.get('login') || '').trim(),
          role: String(fd.get('role') || 'editor') === 'admin' ? 'admin' : 'editor',
          password: String(fd.get('password') || '')
        };
        var errs = [];
        if (!payload.name) { errs.push('Укажите имя.'); }
        if (!/^[A-Za-z0-9][A-Za-z0-9._-]{2,31}$/.test(payload.login)) { errs.push('Логин: 3–32 символа, латиница, цифры, точка, дефис или подчёркивание (начинается с буквы или цифры).'); }
        if (payload.password.length < 8) { errs.push('Пароль должен быть не короче 8 символов.'); }
        if (errs.length) { messageDialog('Проверьте поля', errs); return; }
        var submitBtn = addForm.querySelector('button[type="submit"]');
        if (submitBtn) { submitBtn.disabled = true; }
        apiPost('user_add', payload).then(function (res) {
          if (submitBtn) { submitBtn.disabled = false; }
          if (!res.ok) { handleApiError(res); return; }
          users = res.users || users;
          renderUsers();
          addForm.reset();
          refreshMeta();
          toast('Пользователь «' + payload.name + '» добавлен.', 'ok');
        }).catch(function () { if (submitBtn) { submitBtn.disabled = false; } networkError(); });
      });
    }
  }

  /* ------------------------------------------------------------------ photos */

  function photoExcerpt(text) {
    var s = String(text || '').trim();
    if (s.length > 60) { s = s.slice(0, 60).replace(/\s+\S*$/, '') + '…'; }
    return s || 'без описания';
  }

  function photoCardHtml(it, i, total) {
    var src = siteRoot + it.file;
    var fileName = String(it.file || '').split('/').pop();
    var hasPrev = i > 0;
    var hasNext = i < total - 1;
    return '<article class="ph-card" data-id="' + esc(it.id) + '" data-i="' + i + '">' +
      '<div class="ph-card__thumb' + (it.wide ? ' ph-card__thumb--wide' : '') + '">' +
        '<img src="' + esc(src) + '" alt="" loading="lazy">' +
        '<span class="ph-card__num">' + (i + 1) + '</span>' +
      '</div>' +
      '<div class="ph-card__body">' +
        '<div class="ph-card__top">' +
          '<span class="ph-card__file mono">' + esc(fileName) + '</span>' +
          '<span class="ph-card__moves">' +
            '<button class="iconbtn" type="button" data-photo-move="-1" aria-label="Переместить выше" title="Выше"' + (hasPrev ? '' : ' disabled') + '>↑</button>' +
            '<button class="iconbtn" type="button" data-photo-move="1" aria-label="Переместить ниже" title="Ниже"' + (hasNext ? '' : ' disabled') + '>↓</button>' +
          '</span>' +
        '</div>' +
        '<label class="field">' +
          '<span class="field__label">Описание (alt)</span>' +
          '<textarea class="input" rows="2" maxlength="' + photoMaxAlt + '" data-photo-alt>' + esc(it.alt) + '</textarea>' +
        '</label>' +
        '<label class="ph-check"><input type="checkbox" data-photo-wide' + (it.wide ? ' checked' : '') + '><span>Широкая плитка (2 колонки)</span></label>' +
        '<div class="ph-card__actions">' +
          '<button class="btn btn--primary btn--sm" type="button" data-photo-save disabled>Сохранить</button>' +
          '<button class="btn btn--ghost btn--sm" type="button" data-photo-replace>Заменить</button>' +
          '<button class="btn btn--danger-ghost btn--sm" type="button" data-photo-del' + (total <= 1 ? ' disabled' : '') + '>Удалить</button>' +
        '</div>' +
      '</div>' +
    '</article>';
  }

  function renderPhotos(focusSel) {
    var box = $('#photos-list');
    if (!box) { return; }
    if (!photoDoc || photoProblem === 'corrupt' || photoProblem === 'unreadable') {
      box.innerHTML = '';
    } else {
      box.innerHTML = photoDoc.items.map(function (it, i) { return photoCardHtml(it, i, photoDoc.items.length); }).join('');
      $all('[data-photo-alt]', box).forEach(autoGrow);
    }
    var addBtn = $('#add-photo');
    var count = photoDoc ? photoDoc.items.length : 0;
    if (addBtn) { addBtn.disabled = busy || !photoDoc || count >= photoMaxItems || photoProblem === 'corrupt' || photoProblem === 'unreadable'; }
    var note = $('#photos-count');
    if (note) { note.textContent = 'Фото: ' + count + ' из ' + photoMaxItems + ' (максимум)'; }
    if (focusSel) {
      var target = $(focusSel);
      if (target) {
        target.focus();
        if (target.scrollIntoView) { target.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
      }
    }
  }

  function photoCardState(card, item) {
    var ta = $('[data-photo-alt]', card);
    var wide = $('[data-photo-wide]', card);
    var altNow = ta ? String(ta.value || '').trim() : item.alt;
    var wideNow = wide ? !!wide.checked : !!item.wide;
    return { alt: altNow, wide: wideNow, dirty: altNow !== item.alt || wideNow !== !!item.wide };
  }

  function refreshPhotoCard(card, item) {
    var st = photoCardState(card, item);
    var btn = $('[data-photo-save]', card);
    if (btn) { btn.disabled = busy || !st.dirty; }
    card.classList.toggle('is-dirty', st.dirty);
  }

  function hasDirtyPhotoEdits() {
    var dirty = false;
    if (!photoDoc || photoProblem === 'corrupt' || photoProblem === 'unreadable') { return false; }
    $all('.ph-card', $('#photos-list')).forEach(function (card) {
      var i = Number(card.getAttribute('data-i'));
      var item = photoDoc.items[i];
      if (item && photoCardState(card, item).dirty) { dirty = true; }
    });
    return dirty;
  }

  function applyPhotoData(res) {
    if (!res || !res.ok) { return; }
    photoDoc = normalizePhotos(res.data);
    photoHash = res.hash || '';
    photoProblem = null;
    var pane = $('#tab-photos');
    if (pane) { pane.classList.remove('is-blocked'); }
    var slot = $('#photos-problem-slot');
    if (slot) { slot.innerHTML = ''; }
    renderPhotos();
    refreshMeta();
  }

  function savePhotoMeta(card, i) {
    if (busy) { return; }
    var item = photoDoc.items[i];
    if (!item) { return; }
    var st = photoCardState(card, item);
    if (!st.dirty) { return; }
    if (!st.alt) {
      messageDialog('Проверьте описание', ['Описание не может быть пустым — напишите, что на фото.'], 'Понятно');
      var ta0 = $('[data-photo-alt]', card);
      if (ta0) { ta0.focus(); }
      return;
    }
    if (st.alt.length > photoMaxAlt) {
      messageDialog('Проверьте описание', ['Описание длиннее ' + photoMaxAlt + ' символов.'], 'Понятно');
      return;
    }
    setBusy(true);
    apiPost('photo_update', { baseHash: photoHash, id: item.id, alt: st.alt, wide: st.wide }).then(function (res) {
      setBusy(false);
      if (!res.ok) { handleApiError(res); return; }
      applyPhotoData(res);
      toast('Описание и формат плитки сохранены.', 'ok');
      renderPhotos();
    }).catch(function () { setBusy(false); networkError(); });
  }

  function movePhoto(card, i, dir) {
    if (busy) { return; }
    var item = photoDoc.items[i];
    if (!item) { return; }
    if (photoCardState(card, item).dirty) {
      toast('Сначала сохраните изменения в описании этого фото.', 'error');
      return;
    }
    setBusy(true);
    apiPost('photo_move', { baseHash: photoHash, id: item.id, dir: dir }).then(function (res) {
      setBusy(false);
      if (!res.ok) { handleApiError(res); return; }
      applyPhotoData(res);
      toast('Порядок фото изменён.', 'ok');
      renderPhotos('.ph-card[data-id="' + item.id + '"] [data-photo-move="' + dir + '"]');
    }).catch(function () { setBusy(false); networkError(); });
  }

  function deletePhoto(card, i) {
    if (busy) { return; }
    var item = photoDoc.items[i];
    if (!item) { return; }
    if (photoCardState(card, item).dirty) {
      toast('Сначала сохраните изменения в описании этого фото.', 'error');
      return;
    }
    if (photoDoc.items.length <= 1) {
      toast('В галерее должно остаться хотя бы одно фото.', 'error');
      return;
    }
    confirmDialog(
      'Удалить фото?',
      'Фото «' + photoExcerpt(item.alt) + '» будет удалено из галереи. Файл и файл photos.json сохранятся в резервных копиях — их можно вернуть во вкладке «Бэкапы».',
      'Удалить',
      true
    ).then(function (ok) {
      if (!ok) { return; }
      setBusy(true);
      apiPost('photo_delete', { baseHash: photoHash, id: item.id }).then(function (res) {
        setBusy(false);
        if (!res.ok) { handleApiError(res); return; }
        applyPhotoData(res);
        toast('Фото удалено. Вернуть можно во вкладке «Бэкапы».', 'ok');
        renderPhotos();
      }).catch(function () { setBusy(false); networkError(); });
    });
  }

  function openPhotoDialog(mode, item) {
    if (busy) { return; }
    var isReplace = mode === 'replace' && item;
    var form = document.createElement('form');
    form.className = 'dlg__form';
    form.noValidate = true;
    form.innerHTML =
      '<p class="dlg__text">' + (isReplace
        ? 'Новое фото заменит файл в галерее. Старый файл сохранится в резервной копии.'
        : 'Фото добавится в конец галереи. Сохранится в WebP и обрежется по центру под выбранный формат.') + '</p>' +
      '<label class="field"><span class="field__label">Файл фото</span>' +
        '<input class="input dlg__file" type="file" name="file" accept="image/jpeg,image/png,image/webp" required>' +
        '<span class="field__hint">JPG, PNG или WebP до ' + Math.round(photoMaxBytes / 1048576) + ' МБ. Вертикальное фото — 900×1200, широкое — 1200×900.</span>' +
      '</label>' +
      '<label class="field"><span class="field__label">Описание (alt)</span>' +
        '<textarea class="input" name="alt" rows="2" maxlength="' + photoMaxAlt + '" required placeholder="Что на фото — для незрячих и поисковиков">' + esc(isReplace ? item.alt : '') + '</textarea>' +
      '</label>' +
      '<label class="ph-check"><input type="checkbox" name="wide"' + (isReplace && item.wide ? ' checked' : '') + '><span>Широкая плитка (2 колонки, 4:3)</span></label>' +
      '<p class="dlg__error" data-err role="alert" hidden></p>';

    showDialog({
      title: isReplace ? 'Заменить фото' : 'Добавить фото',
      body: form,
      closeValue: false,
      actions: [
        { label: 'Отмена', value: false, cls: 'btn--ghost' },
        { label: isReplace ? 'Заменить' : 'Добавить', cls: 'btn--primary', onClick: function (e, finish) {
            var err = form.querySelector('[data-err]');
            var showErr = function (msg) { err.textContent = msg; err.hidden = false; };
            err.hidden = true;
            var fileEl = form.elements.file;
            var altEl = form.elements.alt;
            var wideEl = form.elements.wide;
            var alt = String(altEl.value || '').trim();
            var file = fileEl.files && fileEl.files[0];
            if (!file) { showErr('Выберите файл фото.'); return; }
            if (file.size > photoMaxBytes) { showErr('Файл больше ' + Math.round(photoMaxBytes / 1048576) + ' МБ.'); return; }
            if (!alt) { showErr('Добавьте описание фото (alt).'); return; }
            if (alt.length > photoMaxAlt) { showErr('Описание длиннее ' + photoMaxAlt + ' символов.'); return; }
            var fd = new FormData();
            fd.append('mode', isReplace ? 'replace' : 'add');
            if (isReplace) { fd.append('id', item.id); }
            fd.append('baseHash', photoHash);
            fd.append('alt', alt);
            fd.append('wide', wideEl.checked ? '1' : '0');
            fd.append('file', file);
            var buttons = $all('#dlg-actions .btn');
            var primary = $('#dlg-actions .btn--primary');
            var oldLabel = primary ? primary.textContent : '';
            buttons.forEach(function (b) { b.disabled = true; });
            if (primary) { primary.textContent = 'Загружаем…'; }
            apiUploadPhoto(fd).then(function (res) {
              buttons.forEach(function (b) { b.disabled = false; });
              if (primary) { primary.textContent = oldLabel; }
              if (res.ok) {
                applyPhotoData(res);
                finish(true);
                toast(isReplace ? 'Фото заменено. Старый файл — в резервных копиях.' : 'Фото добавлено в галерею.', 'ok');
                renderPhotos();
              } else if (res.error === 'auth' || res.error === 'csrf' || res.error === 'conflict') {
                finish(false);
                handleApiError(res);
              } else {
                var msg = (res.errors && res.errors.length) ? res.errors.join(' ') : (res.message || 'Не удалось загрузить фото.');
                showErr(msg);
              }
            }).catch(function () {
              buttons.forEach(function (b) { b.disabled = false; });
              if (primary) { primary.textContent = oldLabel; }
              showErr('Нет связи с сервером. Проверьте подключение к интернету и попробуйте ещё раз.');
            });
          } }
      ]
    });
  }

  function renderPhotoBackups() {
    var box = $('#photo-backups-list');
    if (!box) { return; }
    if (!photoBackups.length) {
      box.innerHTML = '<p class="empty">Резервных копий фото пока нет — они появятся после первого изменения галереи.</p>';
      return;
    }
    box.innerHTML = photoBackups.map(function (b) {
      return '<div class="row">' +
        '<div class="row__main"><div class="row__title">' + esc(fmtDateTime(b.at)) + '</div>' +
        '<div class="row__sub">' + esc(fmtSize(b.size)) + ' · <span class="mono">' + esc(b.name) + '</span></div></div>' +
        '<div class="row__actions"><button type="button" class="btn btn--ghost btn--sm" data-photo-restore="' + esc(b.name) + '">Вернуть</button></div>' +
      '</div>';
    }).join('');
  }

  function restorePhotoBackup(file) {
    if (busy) { return; }
    var b = null;
    photoBackups.forEach(function (row) { if (row.name === file) { b = row; } });
    if (!b) { toast('Резервная копия не найдена — обновите страницу.', 'error'); return; }
    confirmDialog(
      'Вернуть версию фото?',
      'Галерея будет заменена версией от ' + fmtDateTime(b.at) + '. Текущая версия перед этим сохранится в резервную копию, недостающие файлы восстановятся из резервных копий.',
      'Вернуть',
      false
    ).then(function (ok) {
      if (!ok) { return; }
      setBusy(true);
      apiPost('photo_restore', { baseHash: photoHash, file: file }).then(function (res) {
        setBusy(false);
        if (!res.ok) { handleApiError(res); return; }
        applyPhotoData(res);
        toast('Версия фото от ' + fmtDateTime(b.at) + ' восстановлена.', 'ok');
        renderPhotos();
        switchTab('photos');
      }).catch(function () { setBusy(false); networkError(); });
    });
  }

  function showPhotoProblem() {
    var slot = $('#photos-problem-slot');
    if (!slot) { return; }
    var wrap = document.createElement('div');
    wrap.className = 'problem';
    wrap.appendChild(makeText('h2', 'problem__title', 'Файл фото повреждён или недоступен для чтения'));
    wrap.appendChild(makeText('p', 'problem__text', 'Админка не показывает редактор галереи, чтобы случайно не затереть файл. Пока файл в таком состоянии, блок «Наши фото» на сайте может показывать сообщение об ошибке.'));
    if (photoBackups.length) {
      wrap.appendChild(makeText('p', 'problem__text', 'Верните одну из резервных копий — текущий файл перед этим тоже сохранится в бэкап:'));
      var list = document.createElement('div');
      list.className = 'problem__list';
      photoBackups.slice(0, 8).forEach(function (b) {
        var row = document.createElement('div');
        row.className = 'problem__row';
        row.appendChild(makeText('span', 'problem__when', fmtDateTime(b.at) + ' · ' + fmtSize(b.size)));
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn btn--primary btn--sm';
        btn.setAttribute('data-photo-restore', b.name);
        btn.textContent = 'Вернуть';
        row.appendChild(btn);
        list.appendChild(row);
      });
      wrap.appendChild(list);
    } else {
      wrap.appendChild(makeText('p', 'problem__text', 'Резервных копий пока нет. Загрузите исправленный файл photos.json на хостинг или обратитесь к разработчику.'));
    }
    slot.innerHTML = '';
    slot.appendChild(wrap);
    var pane = $('#tab-photos');
    if (pane) { pane.classList.add('is-blocked'); }
  }

  function showPhotoMissingNotice() {
    var slot = $('#photos-problem-slot');
    if (!slot) { return; }
    slot.innerHTML = '<div class="alert alert--warn" role="status">Файл фото ещё не создан. Проверьте, что на хостинге есть data/photos.json и папка assets/img/gallery.</div>';
  }

  function bindPhotosEvents() {
    var list = $('#photos-list');
    if (list) {
      list.addEventListener('input', function (e) {
        var t = e.target;
        if (!t || !t.getAttribute) { return; }
        var card = t.closest ? t.closest('.ph-card') : null;
        if (!card || !photoDoc) { return; }
        if (t.hasAttribute('data-photo-alt')) { autoGrow(t); }
        var i = Number(card.getAttribute('data-i'));
        if (photoDoc.items[i]) { refreshPhotoCard(card, photoDoc.items[i]); }
      });
      list.addEventListener('change', function (e) {
        var t = e.target;
        if (!t || !t.getAttribute) { return; }
        var card = t.closest ? t.closest('.ph-card') : null;
        if (!card || !photoDoc) { return; }
        var i = Number(card.getAttribute('data-i'));
        if (photoDoc.items[i]) { refreshPhotoCard(card, photoDoc.items[i]); }
      });
      list.addEventListener('click', function (e) {
        var t = e.target;
        var btn = t && t.closest ? t.closest('button') : null;
        if (!btn || !photoDoc) { return; }
        var card = btn.closest('.ph-card');
        if (!card) { return; }
        var i = Number(card.getAttribute('data-i'));
        var item = photoDoc.items[i];
        if (!item) { return; }
        if (btn.hasAttribute('data-photo-move')) {
          movePhoto(card, i, Number(btn.getAttribute('data-photo-move')));
        } else if (btn.hasAttribute('data-photo-save')) {
          savePhotoMeta(card, i);
        } else if (btn.hasAttribute('data-photo-replace')) {
          if (photoCardState(card, item).dirty) { toast('Сначала сохраните изменения в описании этого фото.', 'error'); return; }
          openPhotoDialog('replace', item);
        } else if (btn.hasAttribute('data-photo-del')) {
          deletePhoto(card, i);
        }
      });
      list.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter' || e.shiftKey) { return; }
        var t = e.target;
        if (!t || !t.hasAttribute || !t.hasAttribute('data-photo-alt')) { return; }
        e.preventDefault();
        var card = t.closest('.ph-card');
        if (card && photoDoc) { savePhotoMeta(card, Number(card.getAttribute('data-i'))); }
      });
    }

    var addBtn = $('#add-photo');
    if (addBtn) {
      addBtn.addEventListener('click', function () {
        if (!photoDoc || photoProblem === 'corrupt' || photoProblem === 'unreadable') { return; }
        if (photoDoc.items.length >= photoMaxItems) {
          toast('Достигнут лимит: ' + photoMaxItems + ' фото.', 'error');
          return;
        }
        openPhotoDialog('add', null);
      });
    }

    var slot = $('#photos-problem-slot');
    if (slot) {
      slot.addEventListener('click', function (e) {
        var btn = e.target && e.target.closest ? e.target.closest('[data-photo-restore]') : null;
        if (btn) { restorePhotoBackup(btn.getAttribute('data-photo-restore')); }
      });
    }

    var pbox = $('#photo-backups-list');
    if (pbox) {
      pbox.addEventListener('click', function (e) {
        var btn = e.target && e.target.closest ? e.target.closest('[data-photo-restore]') : null;
        if (btn) { restorePhotoBackup(btn.getAttribute('data-photo-restore')); }
      });
    }
  }

  /* ------------------------------------------------------------------- tabs */

  function switchTab(name) {
    var allowed = ['prices', 'photos', 'backups', 'help'];
    if ($('#tab-users')) { allowed.push('users'); }
    if (allowed.indexOf(name) === -1) { name = 'prices'; }
    currentTab = name;
    $all('.tab').forEach(function (tab) {
      var on = tab.getAttribute('data-tab') === name;
      tab.classList.toggle('is-active', on);
      tab.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    $all('.tabpane').forEach(function (pane) {
      pane.hidden = pane.id !== 'tab-' + name;
    });
    if (name === 'photos') {
      $all('[data-photo-alt]', $('#photos-list')).forEach(autoGrow);
    }
    var bar = $('#savebar');
    if (bar) { bar.hidden = name !== 'prices'; }
  }

  /* -------------------------------------------------------------------- init */

  function bindGlobal() {
    $all('.tab').forEach(function (tab) {
      tab.addEventListener('click', function () { switchTab(tab.getAttribute('data-tab')); });
    });

    var saveBtn = $('#save-btn');
    var revertBtn = $('#revert-btn');
    var addBtn = $('#add-card');
    var cur = $('#currency');
    var openPass = $('[data-open-password]');

    if (saveBtn) { saveBtn.addEventListener('click', save); }
    if (revertBtn) { revertBtn.addEventListener('click', revert); }
    if (addBtn) { addBtn.addEventListener('click', addCard); }
    if (cur) {
      cur.addEventListener('input', function () {
        if (!doc) { return; }
        doc.currency = cur.value;
        refreshAllPreviews();
        refreshDirty();
      });
    }
    if (openPass) { openPass.addEventListener('click', openSelfPasswordDialog); }

    var backupBox = $('#backups-list');
    if (backupBox) {
      backupBox.addEventListener('click', function (e) {
        var btn = e.target.closest ? e.target.closest('[data-restore]') : null;
        if (btn) { restoreBackup(btn.getAttribute('data-restore')); }
      });
    }

    bindUsersEvents();
    bindPhotosEvents();

    document.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && (e.key === 's' || e.key === 'S' || e.key === 'ы')) {
        if (currentTab === 'prices' && !editorBlocked) {
          e.preventDefault();
          if (!busy && isDirty()) { save(); }
        }
      }
    });

    window.addEventListener('beforeunload', function (e) {
      if (!allowLeave && (isDirty() || hasDirtyPhotoEdits())) {
        e.preventDefault();
        e.returnValue = '';
        return '';
      }
      return undefined;
    });
  }

  function init() {
    bindGlobal();
    var dataList = document.createElement('datalist');
    dataList.id = 'units-list';
    dataList.innerHTML = '<option value="с игрока"></option><option value="с человека"></option>';
    document.body.appendChild(dataList);

    doc = boot.doc ? normalizeDoc(boot.doc) : null;
    if (boot.problem === 'corrupt' || boot.problem === 'unreadable') {
      editorBlocked = true;
      if (!doc) { doc = null; }
      var cur0 = $('#currency');
      if (cur0) { cur0.value = '₽'; cur0.disabled = true; }
      renderBackups();
      renderHistory();
      renderUsers();
      renderPhotoBackups();
      renderPhotos();
      showProblem();
      if (photoProblem === 'corrupt' || photoProblem === 'unreadable') { showPhotoProblem(); }
      else if (!photoDoc) { showPhotoMissingNotice(); }
      refreshDirty();
      switchTab('prices');
      return;
    }
    if (!doc) {
      doc = normalizeDoc(boot.emptyDoc) || { currency: '₽', items: [] };
      hash = '';
      showMissingNotice();
    }
    savedDoc = clone(doc);
    baseline = JSON.stringify(serialize());
    var cur1 = $('#currency');
    if (cur1) { cur1.value = doc.currency; }
    renderCards();
    renderBackups();
    renderHistory();
    renderUsers();
    renderPhotoBackups();
    renderPhotos();
    if (photoProblem === 'corrupt' || photoProblem === 'unreadable') { showPhotoProblem(); }
    else if (!photoDoc) { showPhotoMissingNotice(); }
    refreshDirty();
    switchTab('prices');
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
