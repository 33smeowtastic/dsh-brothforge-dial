import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { build, transform } from 'esbuild';
import { dialArtworkAsset } from '../artwork-build.mjs';
import { dialGeometry, opacityForIntro, FINAL_LOCK_PROGRESS, cardBearings, stageInsets, fitNativeDial } from '../src/logic.js';

test('published canvas bounds are viewport-relative and omit the slogan at every width', () => {
  const ring = {x:247.125, y:80.5, width:384, height:384};
  assert.deepEqual(dialGeometry(ring, false, null), {
    cx:439.125, cy:272.5, size:384, compact:false, showTagline:false, tagline:null, coreUrl:null,
  });
  assert.deepEqual(dialGeometry(ring, true, null), {
    cx:439.125, cy:272.5, size:384, compact:true, showTagline:false, tagline:null, coreUrl:null,
  });
});
test('the real card remains hidden before the final lock and can reveal at its cue', () => {
  assert.equal(opacityForIntro(0), 0);
  assert.equal(opacityForIntro(.9), 0);
  assert.equal(opacityForIntro(FINAL_LOCK_PROGRESS - .00001), 0);
  assert.equal(opacityForIntro(FINAL_LOCK_PROGRESS), 1);
  assert.equal(opacityForIntro(null), 1);
});
test('the instrument centers in its frame with the original clearance', () => {
  assert.equal(stageInsets({compact:false, cy:392, size:643.2}, 800, 32), 38);
  assert.equal(stageInsets({compact:true, cy:414, size:276},844), 276);
  assert.equal(stageInsets({compact:true, cy:85, size:130},170), 20);
});
test('the native composer row gets space before the instrument', () => {
  const requested = {size:611, compact:false};
  assert.deepEqual(fitNativeDial(requested,474,4), {size:432,compact:false,maxTop:4});
  assert.deepEqual(fitNativeDial({size:276,compact:true},494,2), {size:276,compact:true,maxTop:180});
  assert.equal(fitNativeDial(requested,120,4), null);
});
test('extension cards share the original orbit without duplicate bearings', () => {
  assert.deepEqual(cardBearings(1), [45]);
  assert.deepEqual(cardBearings(4), [45,-135,-45,135]);
  const bearings = cardBearings(6);
  assert.equal(new Set(bearings).size, 6);
  assert.equal(bearings[0], 45);
  assert.equal(bearings[1] - bearings[0], 60);
});
test('actual vector layers, light rim, scoped SVG references, and 31 ticks survive bundling', async () => {
  const {outputFiles:[bundle]} = await build({
    entryPoints:['src/artwork.js'], bundle:true, format:'esm', platform:'neutral',
    loader:{'.svg':'text','.jpg':'dataurl'}, plugins:[dialArtworkAsset], write:false,
  });
  const {dialArtwork, alignmentScale} = await import('data:text/javascript;base64,' + Buffer.from(bundle.text).toString('base64'));
  const first = dialArtwork(), second = dialArtwork();
  assert.deepEqual([...first.matchAll(/data-ring-part="([^"]+)"/g)].map(m => m[1]), ['scale','mount','outer','middle','inner','face']);
  const ids = [...first.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
  assert.equal(new Set(ids).size, ids.length);
  for (const [,id] of first.matchAll(/(?:href="#|url\(#)([^"\)]+)/g)) {
    assert.ok(ids.includes(id));
    assert.ok(!second.includes(id));
  }
  assert.match(first, /data-mount-rim=""/);
  assert.equal((alignmentScale().match(/<line /g) ?? []).length, 31);
});
test('bundled mineral image is the original pixel data without ancillary provenance metadata', async () => {
  const jpg = await readFile(new URL('../src/assets/carl-mineral-core-SG3OPISY.jpg', import.meta.url));
  assert.equal(createHash('sha256').update(jpg).digest('hex'), 'd825d8c336620898bad5427c18c7f416b967f073094ccfd1ccfe19f9519791f8');
});
test('scoped native visual rules parse without CSS syntax warnings', async () => {
  for (const file of ['dial.css','settings.css']) {
    const css = await readFile(new URL('../src/'+file, import.meta.url),'utf8');
    const result = await transform(css, {loader:'css', sourcefile:file, logLevel:'silent'});
    assert.deepEqual(result.warnings, []);
  }
});
