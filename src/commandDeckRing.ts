import type { GearSound } from './gearSound';

export const RING_PIVOT = { x: 309.45 / 620, y: 316.05 / 620 };
export const COLLAR_VIEWBOX = '-34.45 -41.05 620 620';
const SVG_NS = 'http://www.w3.org/2000/svg';

function svgElement<K extends keyof SVGElementTagNameMap>(
  name: K,
  attributes: Record<string, string | number>,
): SVGElementTagNameMap[K] {
  const element = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value));
  return element;
}

type MotionMode = 'drag' | 'settle';
type DragState = {
  pointerId: number;
  x: number;
  y: number;
  last: number;
  moved: boolean;
  capture: HTMLElement | null;
  card: HTMLButtonElement | null;
};

function signedDegrees(value: number) {
  return ((value + 180) % 360 + 360) % 360 - 180;
}

export function bindCommandDeckRing(
  board: HTMLElement,
  onSettled: (angle: number) => void,
  onDragStart: () => void,
  onCardTap: (card: HTMLButtonElement) => void,
  sound: Pick<GearSound, "begin" | "move" | "stop">,
) {
  const base = board.querySelector<SVGSVGElement>('[data-ring-part="mount"] svg');
  const face = board.querySelector<SVGSVGElement>('[data-ring-part="face"] svg');
  if (!base || !face) return null;

  const collars = [[base, 'baseCut'], [face, 'whiteCut']] as const;
  const hitAreas = collars.map(([svg, outline]) => {
    const prefix = svg.parentElement?.getAttribute('data-svg-prefix') ?? '';
    const hit = svgElement('use', { href: '#' + prefix + outline, fill: 'transparent', class: 'deck-ring-grip' });
    svg.append(hit);
    return hit;
  });
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const motion = { target: 0, velocity: 0, mode: 'drag' as MotionMode, previous: null as number | null, elapsed: 0 };
  let angle = 0;
  let frame = 0;
  let drag: DragState | null = null;
  let consumedCard: HTMLButtonElement | null = null;
  let alignment: { target: number; onAligned: () => void } | null = null;

  function applyAngle(next: number) {
    const delta = next - angle;
    angle = next;
    board.style.setProperty('--ring-angle', `${angle}deg`);
    if (Math.abs(delta) > .05) sound.move(angle, delta * 16);
  }

  function stop() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    alignment = null;
    motion.velocity = 0;
    motion.target = angle;
    motion.previous = null;
    motion.elapsed = 0;
    sound.stop();
  }

  function finishAlignment() {
    const completed = alignment;
    if (!completed) return;
    applyAngle(completed.target);
    stop();
    completed.onAligned();
  }

  function align(bearingAtRest: number, onAligned: () => void) {
    clearDrag();
    stop();
    const start = angle;
    const delta = signedDegrees(bearingAtRest - start);
    alignment = { target: start + delta, onAligned };
    if (reduceMotion.matches || Math.abs(delta) < .05) {
      finishAlignment();
      return;
    }

    const duration = 310 + Math.abs(delta) * 1.7;
    const started = performance.now();
    sound.begin(start);
    function turn(now: number) {
      const progress = Math.min(1, (now - started) / duration);
      if (progress >= 1) {
        finishAlignment();
        return;
      }
      applyAngle(start + delta * (1 - (1 - progress) ** 3));
      frame = requestAnimationFrame(turn);
    }
    frame = requestAnimationFrame(turn);
  }

  // The original Workshop home dial uses these spring coefficients and 6° detents.
  function advance(now: number) {
    const dt = motion.previous === null ? 1 / 60 :
      Math.min(.032, Math.max(.001, (now - motion.previous) / 1000));
    motion.previous = now;
    motion.elapsed += dt;
    const pulling = motion.mode === 'drag';
    const stiffness = pulling ? 190 : 250;
    const damping = pulling ? 29 : 17;
    const steps = Math.ceil(dt / .008);
    const step = dt / steps;
    let next = angle;
    for (let index = 0; index < steps; index += 1) {
      motion.velocity += ((motion.target - next) * stiffness - motion.velocity * damping) * step;
      next += motion.velocity * step;
    }
    applyAngle(next);
    const settled = Math.abs(motion.target - next) < .035 && Math.abs(motion.velocity) < .15;
    if (settled || (!pulling && motion.elapsed > 1.1)) {
      applyAngle(motion.target);
      frame = 0;
      motion.velocity = 0;
      if (!drag) sound.stop();
      if (!pulling) onSettled(angle);
      return;
    }
    frame = requestAnimationFrame(advance);
  }

  function springTo(target: number, mode: MotionMode, velocity = motion.velocity) {
    if (reduceMotion.matches) {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      applyAngle(target);
      motion.target = target;
      motion.velocity = 0;
      return;
    }
    if (mode !== motion.mode || !frame) {
      motion.previous = null;
      motion.elapsed = 0;
    }
    motion.mode = mode;
    motion.target = target;
    motion.velocity = velocity;
    if (!frame) frame = requestAnimationFrame(advance);
  }

  function bearing(event: PointerEvent) {
    const rect = board.getBoundingClientRect();
    return Math.atan2(
      event.clientY - rect.top - rect.height * RING_PIVOT.y,
      event.clientX - rect.left - rect.width * RING_PIVOT.x,
    ) * 180 / Math.PI;
  }

  function begin(event: PointerEvent) {
    if (!event.isPrimary || event.button !== 0 || drag ||
        event.ctrlKey || event.metaKey || event.altKey || event.shiftKey ||
        !(event.target instanceof Element)) return;
    const card = event.target.closest<HTMLButtonElement>('.deck-ring-entry');
    if (!card && !event.target.closest('.deck-ring-grip')) return;
    consumedCard = null;
    if (!card) {
      event.preventDefault();
      stop();
      onDragStart();
      board.dataset.dragging = '';
    }
    const capture = card ? null : board;
    capture?.setPointerCapture(event.pointerId);
    drag = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, last: bearing(event), moved: false, capture, card };
  }

  function move(event: PointerEvent) {
    if (drag?.pointerId !== event.pointerId) return;
    const next = bearing(event);
    const delta = signedDegrees(next - drag.last);
    if (!drag.moved) {
      if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) <= 6) return;
      drag.moved = true;
      if (drag.card) {
        drag.capture = board;
        board.setPointerCapture(event.pointerId);
        stop();
        onDragStart();
        board.dataset.dragging = '';
      }
      sound.begin(angle);
    }
    drag.last = next;
    event.preventDefault();
    springTo(motion.target + delta, 'drag');
  }

  function clearDrag() {
    const previous = drag;
    if (!previous) return null;
    drag = null;
    delete board.dataset.dragging;
    if (previous.capture?.hasPointerCapture(previous.pointerId)) previous.capture.releasePointerCapture(previous.pointerId);
    return previous;
  }

  function finish(event: PointerEvent) {
    if (drag?.pointerId !== event.pointerId) return;
    const finished = clearDrag();
    if (!finished) return;
    if (finished.card && !finished.moved) {
      // The browser can omit a synthesized click for a quick tap after a touch rotation.
      if (event.pointerType === 'touch') {
        consumedCard = finished.card;
        onCardTap(finished.card);
      }
      return;
    }
    consumedCard = finished.card;
    if (!finished.moved || reduceMotion.matches) {
      stop();
      if (finished.moved) onSettled(angle);
      return;
    }
    const rest = angle + Math.max(-14, Math.min(14, motion.target - angle));
    springTo(Math.round(rest / 6) * 6, 'settle', Math.max(-140, Math.min(140, motion.velocity)));
  }

  function suppressConsumedClick(event: MouseEvent) {
    if (!consumedCard || !event.detail || !(event.target instanceof Node) || !consumedCard.contains(event.target)) return;
    consumedCard = null;
    event.preventDefault();
    event.stopPropagation();
  }

  function cancel(event: PointerEvent) {
    if (drag?.pointerId !== event.pointerId) return;
    if (event.type === 'lostpointercapture' && event.target !== drag.capture) return;
    clearDrag();
    stop();
  }

  function hide() {
    if (!document.hidden) return;
    if (alignment) {
      finishAlignment();
      return;
    }
    clearDrag();
    stop();
  }

  board.addEventListener('pointerdown', begin);
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', finish);
  window.addEventListener('pointercancel', cancel);
  board.addEventListener('lostpointercapture', cancel);
  board.addEventListener('click', suppressConsumedClick, true);
  document.addEventListener('visibilitychange', hide);
  applyAngle(0);

  function dispose() {
    board.removeEventListener('pointerdown', begin);
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', finish);
    window.removeEventListener('pointercancel', cancel);
    board.removeEventListener('lostpointercapture', cancel);
    board.removeEventListener('click', suppressConsumedClick, true);
    document.removeEventListener('visibilitychange', hide);
    clearDrag();
    stop();
    hitAreas.forEach(hit => hit.remove());
  }

  function cancelAlignment() {
    if (alignment) stop();
  }

  return { align, angle: () => angle, cancelAlignment, dispose };
}
