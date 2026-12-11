import { createElement, useLayoutEffect, useRef } from 'react';

export const shellKey = '__BROTHFORGE_WORKSHOP_SHELL__';
export const shellEvent = 'brothforge-workshop-shell:change';
export const defaultAppearance = Object.freeze({
  mode: 'dark', primary: '#BFF55C', secondary: '#EBBC63', effects: true, language: 'zh', fontScale: 100,
});

export function observeShell(fn) {
  let current;
  const sync = () => {
    const next = window[shellKey] ?? null;
    if (current === next) return;
    current = next;
    fn(next);
  };
  window.addEventListener(shellEvent, sync);
  sync();
  return () => window.removeEventListener(shellEvent, sync);
}

export function fallbackLayout(width, height) {
  const compact = width <= 560 || height <= 480;
  // The live instrument caps the art host at 670px (288px on mobile) with
  // the authoritative 44px fitter clearance around the conversation frame.
  const artSize = Math.min(compact ? 288 : 670, width - 44, height - 44);
  const size = Math.max(1, artSize * .96);
  return {cx: width * .50, cy: height * .49, size, compact};
}

// Preserve the host's conversation subtree. Its native frame remains in charge
// of the composer, draft, scrolling and view lifecycle.
export function registerSlot(ctx, name, metadata, mount) {
  const isFrame = name === 'conversation.hero.frame';
  function Component(props) {
    const ref = useRef(null);
    const latest = useRef(props);
    latest.current = props;
    useLayoutEffect(() => {
      if (name === 'plugins.bundle.config' && props.view !== 'page') return;
      if (isFrame && !props.hero) return;
      return mount(ref.current, latest.current);
    }, [Boolean(props.hero), props.view]);
    const region = createElement('div', {ref, className: 'bfw-slot-mount', 'data-bfw-slot': name});
    return isFrame ? createElement('div', {style: {display: 'contents'}}, region, props.children) : region;
  }
  return ctx.slots.inject(name, () => ctx.slots.register({name, ...metadata}, Component));
}
