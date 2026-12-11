export const bounded = (value, min, max) => Math.min(max, Math.max(min, value));

// Keep the real inverse card from appearing under the opening card before the sound cue.
export const FINAL_LOCK_PROGRESS = 3220 / 3520;
export function opacityForIntro(progress) {
  return progress == null || progress >= FINAL_LOCK_PROGRESS ? 1 : 0;
}

export function dialGeometry(box, compact, coreUrl) {
  return {
    cx: box.x + box.width / 2, cy: box.y + box.height / 2, size: box.width, compact, coreUrl,
    showTagline: false, tagline: null,
  };
}

export const SETTINGS_WHITE_SECTOR = 45;
export const SETTINGS_CARD_ALIGN = -90 - SETTINGS_WHITE_SECTOR;

export function cardBearings(count) {
  const originals = [SETTINGS_WHITE_SECTOR, -135, -45, 135];
  return count <= originals.length ? originals.slice(0, count) :
    Array.from({length:count}, (_, index) => SETTINGS_WHITE_SECTOR + index * 360 / count);
}

// Like the full Workshop, reserve the measured native composer row first.
export function fitNativeDial(layout, availableHeight, minimumTop) {
  const topPaddingMax = 32, bottomPadding = 6;
  const maxDiameter = Math.floor(availableHeight - topPaddingMax - bottomPadding - minimumTop);
  if (maxDiameter < 96) return null;
  const size = Math.min(layout.size, maxDiameter);
  return { ...layout, size, maxTop: Math.max(minimumTop, Math.floor(availableHeight - size - topPaddingMax - bottomPadding)) };
}

export function stageInsets(layout, height, offset = 0) {
  const min = layout.compact ? 2 : 4;
  const clearance = 6;
  return Math.round(Math.max(min, Math.min(
    layout.cy - layout.size / 2 - offset,
    height - layout.size - clearance - offset,
  )));
}
