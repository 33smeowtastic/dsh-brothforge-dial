import { inspectWebp } from './image-upload.ts';

const maxBytes = 12 * 1024 * 1024;
const formats = new Set([
  'image/gif', 'image/png', 'image/jpeg', 'image/webp', 'image/svg+xml',
  'image/bmp', 'image/x-ms-bmp', 'image/avif', 'image/x-icon', 'image/vnd.microsoft.icon',
]);
export const mediaAccept = [...formats, '.gif', '.png', '.jpg', '.jpeg', '.webp', '.svg', '.bmp', '.avif', '.ico'].join(',');

function detectMime(header, fallback) {
  const ascii = (start, end) => String.fromCharCode(...header.subarray(start, end));
  if (ascii(0, 6) === 'GIF87a' || ascii(0, 6) === 'GIF89a') return 'image/gif';
  if (header[0] === 0x89 && ascii(1, 4) === 'PNG') return 'image/png';
  if (header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff) return 'image/jpeg';
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'image/webp';
  if (ascii(0, 2) === 'BM') return 'image/bmp';
  if (ascii(4, 8) === 'ftyp') return 'image/avif';
  if (header[0] === 0 && header[1] === 0 && header[2] === 1 && header[3] === 0) return 'image/x-icon';
  const text = new TextDecoder().decode(header).trimStart();
  if (text.startsWith('<svg') || (text.startsWith('<?xml') && text.includes('<svg'))) return 'image/svg+xml';
  return fallback;
}

async function readUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(Error('Invalid image'));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

async function describe(file) {
  if (!(file instanceof Blob) || file.size < 1 || file.size > maxBytes) throw Error('Invalid image size');
  const mime = detectMime(new Uint8Array(await file.slice(0, 96).arrayBuffer()), file.type);
  if (!formats.has(mime)) throw Error('Unsupported image format');
  const blob = file.type === mime ? file : file.slice(0, file.size, mime);
  if (mime === 'image/webp') {
    if (!inspectWebp(new Uint8Array(await blob.arrayBuffer()))) throw Error('Invalid WebP');
    const frame = await createImageBitmap(blob);
    frame.close();
  }
  const url = await readUrl(blob);
  const image = new Image();
  image.src = url;
  await image.decode();
  return {blob, url};
}

function openDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('brothforge-dsh-dial:v1', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('artwork');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export function createCoreStore() {
  let value = null, legacy = null, artwork, stopArtwork, migratedWith;
  let version = 0;
  const listeners = new Set();
  const ephemeral = !/^https?:$/.test(location.protocol);
  const pocket = Boolean(document.querySelector('script[data-dsh-pocket-transport-shim="1"]'));
  const native = location.protocol === 'dsh-app:' && location.hostname === 'app';
  const notify = () => { for (const listener of listeners) listener(); };
  function settings() {
    const view = artwork?.snapshot() ?? {mode:pocket?'pocket':native?'desktop':'local',ready:false};
    return {pocket:view.mode==='pocket',locked:view.mode!=='local'&&(!view.ready||view.mode==='pocket'&&view.follow),
      canReset:view.mode==='pocket' ? artwork?.hasOverride('dial')===true : value!==null};
  }
  function refresh() {
    const view = artwork?.snapshot();
    const record = artwork?.effective('dial');
    value = view?.mode==='pocket'||pocket ? record?.image??null : record ? record.image??null : legacy;
    notify();
    if (view?.mode==='desktop'&&view.ready&&legacy&&!artwork.base('dial')&&migratedWith!==artwork) {
      migratedWith=artwork;
      void artwork.update('dial',{image:legacy},{migrate:true}).catch(()=>{});
    }
  }
  // Check the legacy database in the owning renderer as well as the Web UI.
  if ((!ephemeral||native)&&!pocket) void (async () => {
    try {
      const db = await openDb();
      const blob = await new Promise((resolve, reject) => {
        const request = db.transaction('artwork').objectStore('artwork').get('command-core');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      }).finally(() => db.close());
      if (blob instanceof Blob) {
        const next = await describe(blob);
        if (!version) { legacy = next.url; refresh(); }
      }
    } catch { /* The original mineral remains available if the profile cannot be read. */ }
  })();
  let pending = Promise.resolve();
  const store = file => {
    const revision = ++version;
    const job = pending.then(async () => {
      const art = file ? await describe(file) : null;
      if(settings().locked)throw Error('Workshop image editing is unavailable');
      if(artwork?.snapshot().mode !== 'local'&&artwork) {
        await artwork.update('dial',{image:art?.url??null},{clear:!art});
        return;
      }
      if (!ephemeral) {
        const db = await openDb();
        try {
          await new Promise((resolve, reject) => {
            const write = db.transaction('artwork', 'readwrite');
            write.oncomplete = resolve;
            write.onabort = () => reject(write.error ?? Error('Image was not saved'));
            const bucket = write.objectStore('artwork');
            if (art) bucket.put(art.blob, 'command-core');
            else bucket.delete('command-core');
          });
        } finally { db.close(); }
      }
      if (revision === version) { legacy = art?.url ?? null; refresh(); }
    });
    pending = job.catch(() => {});
    return job;
  };
  return {
    get current() { return value; },
    settings,
    connect(next) {
      if(artwork===next)return;
      stopArtwork?.();artwork=next;stopArtwork=artwork?.subscribe(refresh);refresh();
    },
    store,
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
  };
}
