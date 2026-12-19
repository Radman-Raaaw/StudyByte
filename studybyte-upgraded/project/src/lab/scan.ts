/* Turns a photo (book page, QR code or barcode) into text for a chapter.
   Order of attempts:
   1. QR code     -> jsQR reads it. Plain text is used as it is, a web link is fetched, an ISBN is looked up.
   2. Barcode     -> the browser's BarcodeDetector (Chrome, Edge, Android) reads an ISBN, then Open Library (a free API) is asked about it.
   3. Page photo  -> Tesseract.js reads the text. It runs in the browser; the first time it downloads its English data.
   Everything the scanner finds is shown to the student to check and fix before it is saved. */
import jsQR from 'jsqr';

export type Scan = { source: string; title: string; text: string; note: string };
type Status = (message: string) => void;

function loadImage(file: File): Promise<HTMLCanvasElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext('2d');
      URL.revokeObjectURL(url);
      if (!ctx) { reject(new Error('This browser cannot read images.')); return; }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('That file is not an image.')); };
    img.src = url;
  });
}

function readQr(canvas: HTMLCanvasElement): string | null {
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return jsQR(data.data, canvas.width, canvas.height, { inversionAttempts: 'attemptBoth' })?.data ?? null;
}

type DetectorCtor = new (options: { formats: string[] }) => { detect: (image: CanvasImageSource) => Promise<Array<{ rawValue: string }>> };
async function readBarcode(canvas: HTMLCanvasElement): Promise<string | null> {
  const Detector = (window as unknown as { BarcodeDetector?: DetectorCtor }).BarcodeDetector;
  if (!Detector) return null;
  try {
    const found = await new Detector({ formats: ['ean_13', 'ean_8', 'upc_a', 'qr_code'] }).detect(canvas);
    return found[0]?.rawValue ?? null;
  } catch {
    return null;
  }
}

async function readText(canvas: HTMLCanvasElement, status: Status): Promise<string> {
  const { createWorker } = await import('tesseract.js');
  const worker = await createWorker('eng', 1, { logger: (m: { status: string; progress: number }) => status(`Reading the text: ${Math.round(m.progress * 100)}%`) });
  const result = await worker.recognize(canvas);
  await worker.terminate();
  return result.data.text
    .replace(/-\n(\w)/g, '$1') // join words split across lines
    .replace(/[ \t]+/g, ' ')
    .replace(/\n(?!\n)/g, ' ') // lines of one paragraph become one sentence flow
    .replace(/\n{2,}/g, '\n')
    .trim();
}

const descriptionOf = (d: unknown): string => (typeof d === 'string' ? d : typeof d === 'object' && d !== null && 'value' in d ? String((d as { value: unknown }).value) : '');

async function fromIsbn(isbn: string, source: string, status: Status): Promise<Scan> {
  status('Asking Open Library about this book...');
  const res = await fetch(`https://openlibrary.org/isbn/${isbn}.json`);
  if (!res.ok) throw new Error('Open Library does not know that ISBN. Photograph a page of the book instead.');
  const book = (await res.json()) as { title?: string; subjects?: string[]; description?: unknown; works?: Array<{ key: string }> };
  let description = descriptionOf(book.description);
  let subjects = book.subjects ?? [];
  const workKey = book.works?.[0]?.key;
  if (workKey) {
    try {
      const work = (await (await fetch(`https://openlibrary.org${workKey}.json`)).json()) as { description?: unknown; subjects?: string[] };
      description = description || descriptionOf(work.description);
      if (!subjects.length) subjects = work.subjects ?? [];
    } catch { /* the book record alone is enough */ }
  }
  const text = [description, subjects.length ? `The main topics of this book are ${subjects.slice(0, 12).join(', ')}.` : ''].filter(Boolean).join('\n');
  return { source, title: book.title ?? '', text, note: 'Open Library only holds the description and topics of a book, not its pages. Photograph a page for the real chapter text.' };
}

async function fromUrl(url: string, source: string, status: Status): Promise<Scan> {
  status('Reading the web page...');
  const u = new URL(url);
  try {
    if (u.hostname.endsWith('wikipedia.org')) {
      const title = decodeURIComponent(u.pathname.split('/').pop() ?? '');
      const api = `${u.origin}/w/api.php?action=query&prop=extracts&explaintext=1&exsectionformat=plain&redirects=1&titles=${encodeURIComponent(title)}&format=json&origin=*`;
      const json = (await (await fetch(api)).json()) as { query?: { pages?: Record<string, { title?: string; extract?: string }> } };
      const page = Object.values(json.query?.pages ?? {})[0];
      if (page?.extract) return { source, title: page.title ?? title, text: page.extract.slice(0, 20000), note: 'Text from Wikipedia. Check it against your textbook.' };
    }
    const html = await (await fetch(url)).text();
    const doc = new DOMParser().parseFromString(html, 'text/html');
    doc.querySelectorAll('script,style,nav,footer,header,aside').forEach((n) => n.remove());
    const text = Array.from(doc.querySelectorAll('h1,h2,h3,p,li')).map((n) => (n.textContent ?? '').trim()).filter((t) => t.length > 20).join('\n').slice(0, 20000);
    if (!text) throw new Error('empty');
    return { source, title: doc.title, text, note: 'Text from the web page. Trim anything that is not part of the chapter.' };
  } catch {
    throw new Error('That website does not let other sites read it. Open the link, copy the text you need and paste it into the box below.');
  }
}

/** Works out what a scanned or typed code means: an ISBN, a web link or plain text. */
export async function fromPayload(payload: string, source: string, status: Status): Promise<Scan> {
  const clean = payload.trim();
  const digits = clean.replace(/[-\s]/g, '');
  if (/^(97[89]\d{10}|\d{9}[\dXx])$/.test(digits)) return fromIsbn(digits, source, status);
  if (/^https?:\/\//i.test(clean)) return fromUrl(clean, source, status);
  return { source, title: '', text: clean, note: 'The code held plain text.' };
}

export async function scanFile(file: File, status: Status): Promise<Scan> {
  status('Loading your photo...');
  const canvas = await loadImage(file);
  status('Looking for a QR code...');
  const qr = readQr(canvas);
  if (qr) return fromPayload(qr, 'QR code', status);
  status('Looking for a barcode...');
  const bar = await readBarcode(canvas);
  if (bar) return fromPayload(bar, 'Barcode', status);
  status('Reading the text on the page. The first time, this downloads the reader, so it can take a minute...');
  const text = await readText(canvas, status);
  return { source: 'Photo of a page', title: '', text, note: text ? 'Check the text below and fix any mistakes the reader made.' : 'No text was found. Try a brighter, flatter, closer photo.' };
}
