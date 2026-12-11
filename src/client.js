import { defaultAppearance, fallbackLayout, observeShell, registerSlot } from './host.js';
import { alignmentScale, cardOutline, coreMineral, defaultCard, dialArtwork, entryEtch, symbol } from './artwork.js';
import { bindCommandDeckRing, RING_PIVOT } from './commandDeckRing';
import { GearSound } from './gearSound';
import { createCoreStore, mediaAccept } from './media.js';
import { bounded, dialGeometry, opacityForIntro, cardBearings, stageInsets, fitNativeDial, SETTINGS_CARD_ALIGN } from './logic.js';
import dialCss from './dial.css';
import settingsCss from './settings.css';

const packageName = '@brothforge/dsh-dial';
const labels = {
  name: ['机械转盘', 'Mechanical Dial', '機械ダイヤル'],
  settings: ['工坊设置', 'Workshop settings', '工房設定'],
  readoutIntro: ['开场动画', 'Opening animation', 'オープニングアニメーション'],
  readoutParticles: ['字符背景', 'Character field', '文字背景'],
  openSettings: ['进入工坊设置', 'Open Workshop settings', '工房設定を開く'],
  core: ['机械转盘中央图片', 'Mechanical dial center image', '機械ダイヤルの中央画像'],
  hint: ['默认同时用于开场动画与首页机械转盘中心，支持动态 WebP 和 GIF。', 'Shared by the home dial and opening animation by default. Supports animated WebP and GIF.', 'ホームのダイヤルと起動アニメーションで共用します。アニメーション WebP と GIF に対応しています。'],
  upload: ['上传图片', 'Upload', '画像をアップロード'],
  reset: ['恢复默认', 'Reset to default', '既定値に戻す'],
  failure: ['无法读取或保存图片。请重试或选择不超过 12 MiB 的受支持格式。', 'Could not read or save the image. Retry or choose a supported image up to 12 MiB.', '画像を読み込めないか、保存できません。12 MiB 以下の対応画像でお試しください。'],
  sound: ['操作音效（机械拨盘与开场音效）', 'Interaction sounds (dial & intro SFX)', '操作音（ダイヤルと起動時の効果音）'],
  close: ['关闭', 'Close', '閉じる'],
  clearPocket: ['删除 Pocket 覆盖图', 'Remove Pocket override', 'Pocket の上書き画像を削除'],
  entries: ['中控工作入口', 'Command destinations', '操作メニュー'],
  grip: ['机械转盘，使用方向键转动', 'Mechanical dial. Use arrow keys to rotate.', '機械ダイヤル。矢印キーで回転します。'],
};
const langIndex = language => language === 'en' ? 1 : language === 'ja' ? 2 : 0;
const l = (key, prefs) => labels[key][langIndex(prefs.language)];
const pickLabel = (value, language) => value?.[language] ?? value?.en ?? value?.zh ?? '';
const documentLanguage = lang => lang === 'zh' ? 'zh-CN' : lang;
const hex = (value, fallback) => /^#[a-f\d]{6}$/i.test(value) ? value : fallback;
const WARM_CARD_FACE = '#f0f1ea';
const soundKey = 'brothforge-dsh-dial:v1:sound';
function localAppearance() {
  const lang = navigator.language.slice(0, 2);
  let effects = true;
  try { effects = localStorage.getItem(soundKey) !== 'false'; } catch {}
  return {...defaultAppearance, mode: matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light',
    language: lang === 'zh' || lang === 'ja' ? lang : 'en', effects};
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function button(className, icon, size) {
  const node = el('button', className);
  node.type = 'button';
  if (icon) node.innerHTML = symbol(icon, size);
  return node;
}

function labelAction(node, label) {
  node.title = label;
  node.setAttribute('aria-label', label);
}

function installStyle(node, css) {
  const style = el('style');
  style.textContent = css;
  node.append(style);
}

function createController() {
  return {core: createCoreStore()};
}

function mountSettings(node, controller, getAppearance, subscribe, standalone) {
  const form = el('div');
  if (standalone) {
    form.className = 'bfs-settings-body';
    if (node.tagName !== 'DIALOG') node.classList.add('bfw-dial-standalone');
    installStyle(form, settingsCss);
  }
  const media = el('div', 'bfs-settings-media-block');
  const row = el('div', 'bfs-settings-row bfs-settings-media-row');
  const info = el('div', 'bfs-settings-media-info');
  const thumbnail = el('div', 'bfs-settings-media-preview');
  thumbnail.dataset.round = 'true';
  const image = el('img');
  image.alt = '';
  thumbnail.append(image);
  const meta = el('div', 'bfs-settings-media-meta');
  const title = el('strong');
  const hint = el('small');
  meta.append(title, hint);
  info.append(thumbnail, meta);
  const actions = el('div', 'bfs-settings-media-actions');
  const input = el('input');
  input.type = 'file';
  input.hidden = true;
  input.accept = mediaAccept;
  const upload = button('bfs-settings-button', 'upload', 14);
  const uploadText = el('span');
  upload.append(uploadText);
  const reset = button('bfs-settings-button', 'reset', 13);
  const feedback = el('p', 'bfs-settings-feedback');
  feedback.setAttribute('role', 'alert');
  actions.append(input, upload, reset);
  row.append(info, actions);
  media.append(row, feedback);
  form.append(media);
  let soundToggle;
  let soundLabel;
  if (standalone) {
    const sound = el('label', 'bfs-settings-row');
    soundLabel = el('span');
    soundToggle = el('input', 'bfs-settings-switch');
    soundToggle.type = 'checkbox';
    soundToggle.setAttribute('role', 'switch');
    soundToggle.addEventListener('change', () => {
      try { localStorage.setItem(soundKey, String(soundToggle.checked)); } catch {}
      window.dispatchEvent(new Event('brothforge-dial:sound'));
      render();
    });
    sound.append(soundLabel, soundToggle);
    form.append(sound);
  }
  node.append(form);

  let active = true, busy = false, failure = false;
  upload.addEventListener('click', () => input.click());
  reset.addEventListener('click', () => change(null));
  input.addEventListener('change', () => {
    const chosen = input.files[0];
    input.value = '';
    if (chosen) void change(chosen);
  });
  async function change(file) {
    if (busy) return;
    busy = true;
    failure = false;
    render();
    try { await controller.core.store(file); }
    catch { failure = true; }
    finally { busy = false; if (active) render(); }
  }
  function render() {
    const prefs = getAppearance();
    const media = controller.core.settings();
    form.lang = documentLanguage(prefs.language);
    if (standalone) {
      form.dataset.bfsTheme = prefs.mode;
      form.style.setProperty('--accent', hex(prefs.primary, '#BFF55C'));
      soundLabel.textContent = l('sound', prefs);
      soundToggle.checked = prefs.effects !== false;
    }
    title.textContent = l('core', prefs);
    hint.textContent = l('hint', prefs);
    uploadText.textContent = l('upload', prefs);
    input.setAttribute('aria-label', title.textContent);
    labelAction(reset, l(media.pocket ? 'clearPocket' : 'reset', prefs));
    upload.disabled = input.disabled = reset.disabled = busy || media.locked;
    reset.hidden = !media.canReset || media.locked;
    if (reset.hidden && document.activeElement === reset) upload.focus({preventScroll: true});
    const src = controller.core.current ?? coreMineral;
    if (image.getAttribute('src') !== src) image.src = src;
    feedback.hidden = !failure;
    feedback.textContent = failure ? l('failure', prefs) : '';
  }
  const stopMedia = controller.core.subscribe(render);
  const stopAppearance = subscribe?.(render);
  render();
  return () => {
    active = false;
    stopMedia();
    stopAppearance?.();
    if (standalone && node.tagName !== 'DIALOG') node.classList.remove('bfw-dial-standalone');
    form.remove();
  };
}

let dialSequence = 0;
export function mountDial(node, props = {}, controller = createController(), readModules) {
  const id = ++dialSequence;
  const root = el('section', 'bfw-dial bfs-dial');
  root.dataset.bfwDial = '';
  installStyle(root, dialCss);
  const art = el('div', 'bfs-art-host bfs-dial-art');
  const artSurface = el('div');
  artSurface.dataset.bfwDialArt = '';
  const deck = el('div', 'command-deck');
  deck.dataset.commandDeck = '';
  const stage = el('div', 'bf-instrument-stage');
  const instrument = el('div', 'deck-instrument');
  const board = el('div', 'deck-assembly');
  board.dataset.bfwDialRing = '';
  board.style.setProperty('--deck-ring-pivot-x', RING_PIVOT.x * 100 + '%');
  board.style.setProperty('--deck-ring-pivot-y', RING_PIVOT.y * 100 + '%');
  const artwork = el('div', 'deck-ring-artwork');
  artwork.innerHTML = dialArtwork();
  const core = button('deck-ring-picture bfs-dial-core');
  core.dataset.ringPart = 'picture';
  const picture = el('img');
  picture.alt = '';
  const affordance = el('span', 'deck-ring-picture-affordance');
  affordance.innerHTML = symbol('settings');
  affordance.setAttribute('aria-hidden', 'true');
  core.append(picture, affordance);
  artwork.insertBefore(core, artwork.querySelector('[data-ring-part="outer"]'));
  board.append(artwork);
  board.insertAdjacentHTML('beforeend', alignmentScale());
  const scale = board.querySelector('.deck-ring-index');
  const dock = el('nav', 'deck-ring-entries');
  dock.dataset.bfwDialCards = '';
  board.append(dock);
  const readout = el('div', 'deck-readout-anchor');
  readout.id = 'bfw-dial-readout-' + id;
  readout.hidden = true;
  const panel = el('div', 'deck-readout');
  const enter = button('deck-readout-plate');
  enter.innerHTML = '<svg class="deck-readout-surface" viewBox="0 0 210 146" preserveAspectRatio="none" aria-hidden="true">' +
    '<path d="M13 .75H167Q175 .75 181 7L203 29Q209.25 35 209.25 43V132Q209.25 145.25 196 145.25H13Q.75 145.25 .75 132V14Q.75 .75 13 .75Z"/></svg>';
  const meta = el('span', 'deck-readout-code');
  const metaCopy = el('span', 'deck-readout-code-copy');
  const code = el('span', 'deck-readout-index', '00');
  const caption = el('span', 'deck-readout-caption');
  const barcode = el('span', 'deck-readout-barcode');
  barcode.setAttribute('aria-hidden', 'true');
  metaCopy.append(code, document.createTextNode(' · '), caption);
  meta.append(metaCopy, barcode);
  const readoutTitle = el('strong', 'deck-readout-title');
  const status = el('span', 'deck-readout-status');
  status.id = readout.id + '-description';
  enter.setAttribute('aria-describedby', status.id);
  const statusRow = key => {
    const row = el('span', 'deck-readout-row');
    row.dataset.readoutState = key;
    const label = el('span', 'deck-readout-label');
    const value = el('span', 'deck-readout-value');
    row.append(label, value);
    status.append(row);
    return {row, label, value};
  };
  const states = [['intro','readoutIntro'],['dial','name'],['particles','readoutParticles']]
    .map(([id, key]) => ({id, key, ...statusRow(id)}));
  let statusRequest = 0, lastStatusSlots;
  const paintStatus = (item, on) => {
    item.row.dataset.active = on === undefined ? 'unknown' : String(on);
    item.value.textContent = on === undefined ? '—' : on ? 'On' : 'Off';
  };
  async function refreshReadout() {
    const request = ++statusRequest;
    for (const item of states) paintStatus(item, item.id === 'dial' ? true : undefined);
    try {
      const modules = await readModules?.();
      if (readout.hidden || request !== statusRequest || !Array.isArray(modules)) return;
      for (const item of states) {
        const enabled = modules.find(module => module.id === item.id)?.enabled;
        paintStatus(item, typeof enabled === 'boolean' ? enabled : undefined);
      }
    } catch { /* A failed read is unknown, not a false Off. */ }
  }
  const enterIcon = el('span', 'deck-readout-open');
  enterIcon.innerHTML = symbol('arrow', 17);
  enter.append(meta, readoutTitle, status, enterIcon);
  const closeReadout = button('deck-readout-close', 'close', 16);
  panel.append(enter, closeReadout);
  readout.append(panel);
  board.append(readout);
  core.setAttribute('aria-controls', readout.id);
  instrument.append(board);
  stage.append(instrument);
  deck.append(stage);
  artSurface.append(deck);
  art.append(artSurface);

  const dialog = el('dialog', 'bfw-dial-standalone');
  const heading = el('header');
  const title = el('h2');
  title.id = 'bfw-dial-title-' + id;
  const dismiss = button('bfs-settings-button', 'close', 16);
  dismiss.addEventListener('click', () => dialog.close());
  heading.append(title, dismiss);
  dialog.setAttribute('aria-labelledby', title.id);
  root.append(art, dialog);
  node.append(root);

  const explicitStage = node.closest('[data-bfw-stage]');
  const container = explicitStage ?? node.closest('[data-conversation-content]') ?? node.parentElement ?? node;
  const nativeComposer = explicitStage ? null : container.querySelector('[data-composer-seat]');
  const scheme = matchMedia('(prefers-color-scheme: dark)');
  const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
  const gear = new GearSound();
  let frame = 0, bus, stopBus, lastLayout, lastCards, lastAppearance, stopDialog, refocus;
  let settingsTrigger;
  let onScreen = true;
  let compact = false;
  const appearance = () => bus?.getSnapshot().appearance ?? localAppearance();
  const schedule = () => { if (!frame) frame = requestAnimationFrame(measure); };

  function openSettings() {
    if (readout.hidden || dialog.open) return;
    refocus = settingsTrigger?.isConnected ? settingsTrigger : core;
    hideSettingsPreview();
    if (bus?.openSettings()) return;
    stopDialog = mountSettings(dialog, controller, appearance, undefined, true);
    dialog.querySelector('.bfs-settings-body').prepend(heading);
    dialog.showModal();
  }
  dialog.addEventListener('close', () => {
    stopDialog?.();
    stopDialog = undefined;
    if (refocus instanceof HTMLElement && refocus.isConnected) refocus.focus({preventScroll: true});
    refocus = null;
  });

  function showReadout(visible) {
    readout.hidden = !visible;
    core.setAttribute('aria-expanded', String(visible));
    dock.querySelector('.deck-ring-entry')?.setAttribute('aria-expanded', String(visible));
    scale.dataset.aligned = String(visible);
    if (visible) void refreshReadout();
    else statusRequest++;
  }

  function hideSettingsPreview(restoreFocus = false) {
    if (!settingsTrigger) return;
    ring?.cancelAlignment();
    showReadout(false);
    if (restoreFocus) (settingsTrigger.isConnected ? settingsTrigger : core).focus({preventScroll:true});
    settingsTrigger = undefined;
  }

  function revealSettings(trigger, viaKeyboard) {
    if (settingsTrigger || !ring) return;
    settingsTrigger = trigger;
    ring.align(SETTINGS_CARD_ALIGN, () => {
      showReadout(true);
      if (viaKeyboard && document.activeElement === trigger) enter.focus({preventScroll:true});
    });
  }

  function selectSettingsCard(card, viaKeyboard) {
    if (readout.hidden) revealSettings(card, viaKeyboard);
    else openSettings();
  }

  core.addEventListener('click', event => revealSettings(core, event.detail === 0));
  enter.addEventListener('click', openSettings);
  closeReadout.addEventListener('click', () => hideSettingsPreview(true));

  function announceHandoff() {
    const introProgress = bus?.getSnapshot().introProgress ?? null;
    art.style.setProperty('--dial-reveal', String(opacityForIntro(introProgress)));
    art.inert = introProgress !== null;
    board.dataset.running = String(onScreen && !document.hidden && !motionPreference.matches && introProgress === null);
  }

  function updateSound() {
    const enabled = appearance().effects !== false && !document.hidden;
    gear.setEnabled(enabled);
    if (!enabled) gear.suspend();
  }

  const ring = bindCommandDeckRing(board, angle => {
    scale.dataset.aligned = String(Math.abs(((angle - SETTINGS_CARD_ALIGN) % 360 + 540) % 360 - 180) < 3);
    schedule();
  }, () => {
    hideSettingsPreview();
    scale.dataset.aligned = 'false';
  }, card => {
    if (card.dataset.entry === defaultCard.id) selectSettingsCard(card, false);
    else cardActions.get(card)?.();
  }, gear);
  const warm = event => {
    if (event.isTrusted && !document.hidden) gear.prepare(true);
  };
  board.addEventListener('pointerdown', warm, {passive:true, capture:true});
  board.addEventListener('keydown', event => {
    if (event.isComposing) return;
    if (event.key === 'Escape' && settingsTrigger) {
      event.stopPropagation();
      hideSettingsPreview(true);
      return;
    }
    if (!ring || !['ArrowLeft','ArrowRight','Home'].includes(event.key)) return;
    event.preventDefault();
    hideSettingsPreview();
    warm(event);
    const offset = event.key === 'Home' ? -ring.angle() : event.key === 'ArrowLeft' ? -6 : 6;
    ring.align(ring.angle() + offset, schedule);
  });
  const cardActions = new WeakMap();
  function renderCards(entries, prefs) {
    const focussed = dock.contains(document.activeElement) ? document.activeElement.dataset.entry : undefined;
    const cards = [defaultCard, ...entries.filter(card => card.id !== defaultCard.id)];
    const bearings = cardBearings(cards.length);
    dock.replaceChildren();
    cards.forEach((item, index) => {
      const slot = el('div', 'deck-ring-slot');
      slot.style.setProperty('--corner', bearings[index] + 'deg');
      const card = button('deck-ring-entry');
      card.dataset.entry = item.id;
      card.dataset.card = item.id;
      if (index === 0) card.dataset.focused = 'true';
      if (index === 3) card.dataset.entryTheme = 'inverse';
      const text = pickLabel(item.title, prefs.language);
      card.setAttribute('aria-label', text);
      card.innerHTML = '<svg class="deck-entry-surface" viewBox="0 0 180 102" preserveAspectRatio="none" aria-hidden="true">' +
        '<path d="' + cardOutline + '" vector-effect="non-scaling-stroke"/></svg>' +
        '<span class="deck-entry-tools">' + symbol(index === 0 ? 'settings' : 'card', 16, 'deck-entry-icon') + entryEtch + '</span>';
      card.append(el('strong', '', text));
      const detail = el('span', 'deck-entry-foot');
      detail.append(el('span', '', pickLabel(item.description, prefs.language)));
      detail.insertAdjacentHTML('beforeend', symbol('arrow', 12, '', 1.3));
      card.append(detail);
      if (index === 0) {
        card.setAttribute('aria-controls', readout.id);
        card.setAttribute('aria-expanded', String(!readout.hidden));
        card.addEventListener('click', event => selectSettingsCard(card, event.detail === 0));
      } else if (typeof item.action === 'function') {
        cardActions.set(card, item.action);
        card.addEventListener('click', () => cardActions.get(card)?.());
      } else card.disabled = true;
      slot.append(card);
      dock.append(slot);
      if (focussed === item.id) card.focus({preventScroll:true});
    });
  }

  function measure() {
    frame = 0;
    if (!root.isConnected) return;
    const area = container.getBoundingClientRect();
    const viewportHeight = Math.max(1, innerHeight - Math.max(0, area.top));
    const zoom = root.currentCSSZoom || 1;
    const width = Math.min(innerWidth, area.width || innerWidth) / zoom;
    const hostHeight = area.height ? Math.min(viewportHeight, area.height) : viewportHeight;
    const height = hostHeight / zoom;
    const preferred = fallbackLayout(width, height);
    const minimumTop = preferred.compact ? 2 : 4;
    const read = value => parseFloat(value) || 0;
    let layout = preferred;
    if (nativeComposer) {
      const host = getComputedStyle(container), row = getComputedStyle(nativeComposer);
      const composerHeight = nativeComposer.getBoundingClientRect().height / zoom;
      const reserved = composerHeight + read(row.marginBlockStart) + read(row.marginBlockEnd)
        + read(host.paddingBlockStart) + read(host.paddingBlockEnd) + read(host.rowGap);
      layout = fitNativeDial(preferred, height - reserved - 12, minimumTop);
    }
    root.toggleAttribute('data-fit-hidden', !layout);
    if (!layout) {
      if (lastLayout) bus?.publishDialLayout(null);
      lastLayout = null;
      return;
    }
    compact = layout.compact;
    root.dataset.compact = String(compact);
    root.style.setProperty('--dial-instrument-size', layout.size / .96 + 'px');
    const relativeTop = (root.getBoundingClientRect().top - area.top) / zoom;
    const padding = parseFloat(getComputedStyle(instrument).paddingTop) || 0;
    root.style.setProperty('--dial-stage-top', Math.min(layout.maxTop ?? Infinity, stageInsets(layout, height, relativeTop + padding)) + 'px');
    if (!bus) return;
    const box = board.getBoundingClientRect();
    if (box.width < 1 || box.height < 1) {
      if (lastLayout) bus.publishDialLayout(null);
      lastLayout = null;
      return;
    }
    const geometry = dialGeometry(box, compact, controller.core.current);
    const pivotX = box.x + box.width * RING_PIVOT.x, pivotY = box.y + box.height * RING_PIVOT.y;
    const cards = [...dock.querySelectorAll('.deck-ring-entry')].map(card => {
      const bounds = card.getBoundingClientRect();
      const dx = bounds.x + bounds.width / 2 - pivotX, dy = bounds.y + bounds.height / 2 - pivotY;
      return {
        id: card.dataset.entry, bearing: Math.atan2(dy, dx) * 180 / Math.PI,
        radius: Math.hypot(dx, dy) / box.width, width: bounds.width / box.width, height: bounds.height / box.height,
        detailVisible: getComputedStyle(card.querySelector('.deck-entry-foot')).display !== 'none',
      };
    });
    const next = {...geometry, cards};
    const signature = JSON.stringify(next);
    if (signature !== lastLayout) {
      lastLayout = signature;
      bus.publishDialLayout(next);
    }
  }

  function render() {
    const prefs = appearance();
    const snap = bus?.getSnapshot();
    const languageChanged = lastAppearance?.language !== prefs.language;
    announceHandoff();
    if (lastAppearance !== prefs) {
      lastAppearance = prefs;
      const theme = prefs.mode;
      root.dataset.bfsTheme = root.dataset.bfsHostTheme = deck.dataset.theme = theme;
      root.lang = documentLanguage(prefs.language);
      root.style.setProperty('--accent', hex(prefs.primary, '#BFF55C'));
      root.style.setProperty('--secondary-accent', hex(prefs.secondary, '#EBBC63'));
      const primary = hex(prefs.primary, '#BFF55C'), secondary = hex(prefs.secondary, '#EBBC63');
      const fit = bus?.colorFit;
      if (fit) {
        root.style.setProperty('--dial-icon-on-light', fit.accent(primary, WARM_CARD_FACE, 3));
        root.style.setProperty('--dial-icon-on-dark', fit.accent(primary, '#36383b', 3));
        root.style.setProperty('--dial-signal-on-light', fit.accent(secondary, WARM_CARD_FACE, 3));
        root.style.setProperty('--dial-signal-on-dark', fit.accent(secondary, '#36383b', 3));
        root.style.setProperty('--dial-id-ink', fit.accent(primary, WARM_CARD_FACE, 4.8));
        root.style.setProperty('--dial-close-ink', fit.ink(WARM_CARD_FACE));
        root.style.setProperty('--dial-enter-ink', fit.ink('#171d20'));
      }
      root.style.setProperty('--dial-font', 14 * bounded(prefs.fontScale ?? 100, 85, 130) / 100 + 'px');
      root.setAttribute('aria-label', l('name', prefs));
      board.setAttribute('aria-label', l('grip', prefs));
      dock.setAttribute('aria-label', l('entries', prefs));
      title.textContent = l('settings', prefs);
      caption.textContent = pickLabel(defaultCard.description, prefs.language);
      readoutTitle.textContent = l('settings', prefs);
      for (const item of states) item.label.textContent = l(item.key, prefs);
      labelAction(enter, l('openSettings', prefs));
      labelAction(closeReadout, l('close', prefs));
      labelAction(core, pickLabel(defaultCard.title, prefs.language));
      labelAction(dismiss, l('close', prefs));
      updateSound();
      schedule();
    }
    if (lastStatusSlots !== snap?.settings) {
      lastStatusSlots = snap?.settings;
      if (!readout.hidden) void refreshReadout();
    }
    if (languageChanged || lastCards !== snap?.cards || !dock.childElementCount) {
      hideSettingsPreview();
      lastCards = snap?.cards;
      renderCards(lastCards ?? [], prefs);
      schedule();
    }
  }

  function updateMedia() {
    const source = controller.core.current ?? coreMineral;
    picture.src = source;
    const custom = Boolean(controller.core.current);
    core.dataset.bfsPictureReady = String(custom);
    core.style.setProperty('--bfs-core-bleed', 'url("' + source + '")');
    schedule();
  }
  picture.addEventListener('error', () => {
    if (picture.getAttribute('src') !== coreMineral) {
      picture.src = coreMineral;
      core.style.setProperty('--bfs-core-bleed', 'url("' + coreMineral + '")');
    }
  });

  const resize = new ResizeObserver(schedule);
  for (const observed of new Set([node, container, board, nativeComposer])) if (observed) resize.observe(observed);
  const intersection = new IntersectionObserver(([entry]) => { onScreen = entry.isIntersecting; announceHandoff(); });
  intersection.observe(board);
  const visibility = () => { announceHandoff(); updateSound(); };
  document.addEventListener('visibilitychange', visibility);
  motionPreference.addEventListener('change', announceHandoff);
  const stopMedia = controller.core.subscribe(updateMedia);
  const stopShell = observeShell(next => {
    if (next === bus) return;
    stopBus?.();
    if (bus && lastLayout) bus.publishDialLayout(null);
    bus = next;
    lastAppearance = undefined;
    lastLayout = null;
    stopBus = bus?.subscribe(render);
    render();
    schedule();
  });
  window.addEventListener('resize', schedule, {passive:true});
  window.addEventListener('scroll', schedule, {capture:true, passive:true});
  window.visualViewport?.addEventListener('resize', schedule);
  window.visualViewport?.addEventListener('scroll', schedule);
  window.addEventListener('brothforge-dial:sound', render);
  scheme.addEventListener('change', render);
  render();
  showReadout(false);
  updateMedia();

  return () => {
    statusRequest++;
    stopShell();
    stopBus?.();
    if (bus && lastLayout) bus.publishDialLayout(null);
    stopDialog?.();
    stopMedia();
    ring?.dispose();
    gear.dispose();
    if (frame) cancelAnimationFrame(frame);
    resize.disconnect();
    intersection.disconnect();
    document.removeEventListener('visibilitychange', visibility);
    motionPreference.removeEventListener('change', announceHandoff);
    window.removeEventListener('resize', schedule);
    window.removeEventListener('scroll', schedule, true);
    window.visualViewport?.removeEventListener('resize', schedule);
    window.visualViewport?.removeEventListener('scroll', schedule);
    window.removeEventListener('brothforge-dial:sound', render);
    scheme.removeEventListener('change', render);
    root.remove();
  };
}

export const inject = ['slots', 'connection'];

export function apply(ctx) {
  const controller = createController();
  const readModules = async () => {
    const reply = await ctx.connection?.rpc.call('/api','brothforgeShell/suiteStatus',{args:{}},AbortSignal.timeout(12_000));
    return reply?.ok ? reply.value : undefined;
  };
  ctx.effect(() => {
    let remove;
    const stop = observeShell(bus => {
      remove?.();
      controller.core.connect(bus?.artwork);
      remove = bus?.registerSettings('dial', {
        title: {zh:labels.name[0], en:labels.name[1], ja:labels.name[2]},
        mount: node => mountSettings(node, controller, () => bus.getSnapshot().appearance, bus.subscribe, false),
      });
    });
    return () => { stop(); remove?.(); controller.core.connect(null); };
  });
  registerSlot(ctx, 'conversation.hero.frame', {id:'brothforge-dial', order:-10}, (node, props) => {
    if (props.hero && !node.closest('[data-rightbar-col]')) return mountDial(node, props, controller, readModules);
  });
  registerSlot(ctx, 'plugins.bundle.config', {key:packageName, priority:0}, (node, props) => {
    if (props.view !== 'page') return;
    let bus, stopBus, notify = () => {};
    const stop = observeShell(next => {
      stopBus?.();
      bus = next;
      stopBus = bus?.subscribe(() => notify());
      notify();
    });
    const clear = mountSettings(node, controller, () => bus?.getSnapshot().appearance ?? localAppearance(), fn => { notify = fn; }, true);
    return () => { stop(); stopBus?.(); clear(); };
  });
  registerSlot(ctx, 'conversation.hero.brand.mark', {id:'brothforge-dial-brand', priority:-10}, node => { node.hidden = true; });
}
