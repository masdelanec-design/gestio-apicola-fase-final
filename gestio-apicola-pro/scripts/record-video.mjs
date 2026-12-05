// Gravació de pantalles reals de Gestió Apícola Pro per al vídeo promocional.
//
// Executa l'app de veritat (Vite dev a l'atzar 5173 o la que indiqui VIDEO_BASE_URL),
// amb dades de demostració creades a través de la interfície, i grava les pantalles
// amb captures CDP (~25 fps) → MP4 (H.264, 25 fps, 1080×2400 = 9:20 vertical).
//
// Ús:   node scripts/record-video.mjs            (cal el dev server a :5173)
// Sortida: ../../video/gravacions/NN-nom.mp4
//
// Les dades creades aquí són DE DEMOSTRACIÓ ("Apiari de prova", textos amb
// «demostració»). Per al vídeo final, gravar amb les dades reals al mòbil.

import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';

const require = createRequire(import.meta.url);
const ffmpegPath = require('@ffmpeg-installer/ffmpeg').path;

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = resolve(HERE, '../../video/gravacions');
const BASE = process.env.VIDEO_BASE_URL ?? 'http://127.0.0.1:5173';

const VW = 360;   // amplada CSS (logical)
const VH = 800;   // alçada CSS
const DSF = 3;    // deviceScaleFactor → 1080×2400

// ---------------------------------------------------------------------------
// Entorn de Chromium (libs d'Amazon Linux 2023 per al nss/nspr que falten a Debian)
// ---------------------------------------------------------------------------
async function ensureLibs() {
  const libDir = '/tmp/al2023/lib';
  if (!existsSync(join(libDir, 'libnss3.so'))) {
    const mod = require('@sparticuz/chromium');
    await mod.inflate(resolve(HERE, '../node_modules/@sparticuz/chromium/bin/al2023.tar.br'));
  }
  process.env.LD_LIBRARY_PATH = [libDir, process.env.LD_LIBRARY_PATH].filter(Boolean).join(':');
  process.env.FONTCONFIG_PATH ??= '/tmp/fonts';
}

// ---------------------------------------------------------------------------
// Utilitats de interfície
// ---------------------------------------------------------------------------
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForText(page, text, timeout = 15000) {
  await page.waitForFunction(
    (t) => document.body && document.body.innerText.includes(t),
    { timeout },
    text,
  );
}

async function goto(page, hash) {
  await page.evaluate((h) => { location.hash = h; }, hash);
  await sleep(400);
}

/** Troba un element <a>/<button>/<label> pel text (exacte primer, després contingut). */
async function findHandle(page, text, { selector = 'a, button, [role=button], label.segmented__option' } = {}) {
  const found = await page.evaluate((t, sel) => {
    const els = [...document.querySelectorAll(sel)];
    return (
      els.find((e) => e.textContent.trim() === t) ??
      els.find((e) => e.textContent.trim().includes(t)) ??
      null
    )?.textContent.trim() ?? null;
  }, text, selector);
  if (!found) return null;
  const handles = await page.$$((selector));
  for (const h of handles) {
    const t = (await h.evaluate((e) => e.textContent.trim())).replace(/\s+/g, ' ');
    const target = text.replace(/\s+/g, ' ');
    if (t === target || t.includes(target)) return h;
  }
  return null;
}

/** Clic real (amb desplaçament automàtic a la vista) pel text. */
async function tapText(page, text, opts = {}) {
  const h = await findHandle(page, text, opts);
  if (!h) throw new Error(`No s'ha trobat cap element amb text: «${text}»`);
  await h.evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await sleep(120);
  if (opts.tap !== false && page.touchscreen) await h.tap();
  else await h.click();
  await sleep(opts.settle ?? 450);
}

/** Selecciona un <select> pel seu <label> exacte, triant l'opció que conté `option`. */
async function selectByLabel(page, label, option) {
  const ok = await page.evaluate((label, option) => {
    const labs = [...document.querySelectorAll('label')];
    const lab = labs.find((l) => l.textContent.trim() === label);
    if (!lab) return 'no-label';
    const el = document.getElementById(lab.htmlFor);
    if (!el || el.tagName !== 'SELECT') return 'no-select';
    const opt = [...el.options].find((o) => o.text.includes(option)) ?? [...el.options].find((o) => o.value === option);
    if (!opt) return 'no-option';
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set;
    setter.call(el, opt.value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return 'ok';
  }, label, option);
  if (ok !== 'ok') throw new Error(`selectByLabel(${label}, ${option}): ${ok}`);
  await sleep(300);
}

/** Omple un input/textarea pel seu <label> exacte (esdeveniments natives per a React). */
async function fillByLabel(page, label, value) {
  const ok = await page.evaluate((label, value) => {
    const labs = [...document.querySelectorAll('label')];
    const lab = labs.find((l) => l.textContent.trim() === label);
    if (!lab) return 'no-label';
    const el = document.getElementById(lab.htmlFor);
    if (!el || (el.tagName !== 'INPUT' && el.tagName !== 'TEXTAREA')) return 'no-input';
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
    setter.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return 'ok';
  }, label, value);
  if (ok !== 'ok') throw new Error(`fillByLabel(${label}): ${ok}`);
  await sleep(200);
}

/** Escriu amb el teclat (per a les gravacions: es veu la mà digital escriuent). */
async function typeByLabel(page, label, text, delay = 55) {
  const el = await page.evaluateHandle((label) => {
    const lab = [...document.querySelectorAll('label')].find((l) => l.textContent.trim() === label);
    return lab ? document.getElementById(lab.htmlFor) : null;
  }, label);
  const h = el.asElement();
  if (!h) throw new Error(`typeByLabel: sense element per a «${label}»`);
  await h.click({ clickCount: 3 }); // selecciona tot (per si queda algo)
  await page.keyboard.press('Backspace');
  await h.type(text, { delay });
  await sleep(250);
}

/** Clic sobre una opció d'un <fieldset class="segmented"> pel legend i l'opció. */
async function clickSegment(page, legend, option) {
  const ok = await page.evaluate((legend, option) => {
    const fs = [...document.querySelectorAll('fieldset.segmented')].find(
      (f) => f.querySelector('legend')?.textContent.trim() === legend,
    );
    if (!fs) return 'no-fieldset';
    const lab = [...fs.querySelectorAll('.segmented__option')].find(
      (l) => l.textContent.trim() === option,
    );
    if (!lab) return 'no-option';
    lab.click();
    return 'ok';
  }, legend, option);
  if (ok !== 'ok') throw new Error(`clickSegment(${legend}, ${option}): ${ok}`);
  await sleep(300);
}

/** Desplaçament suau de l'element que realment fa scroll (pàgina o contenidor). */
async function smoothScroll(page, delta, duration = 4000) {
  await page.evaluate(async (delta, duration) => {
    const cands = [document.scrollingElement, document.querySelector('main'), ...document.querySelectorAll('main *')];
    let best = null;
    let bestAmt = 0;
    for (const e of cands) {
      if (!e || e.scrollHeight <= e.clientHeight + 40) continue;
      const amt = e.scrollHeight - e.clientHeight;
      if (amt > bestAmt) { best = e; bestAmt = amt; }
    }
    if (!best) return;
    const max = best.scrollHeight - best.clientHeight;
    const start = best.scrollTop;
    const target = Math.max(0, Math.min(max, start + delta));
    const realDelta = target - start;
    if (Math.abs(realDelta) < 4) return;
    const t0 = performance.now();
    await new Promise((res) => {
      const step = (t) => {
        const p = Math.min(1, (t - t0) / duration);
        const ease = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
        best.scrollTop = start + realDelta * ease;
        if (p < 1) requestAnimationFrame(step);
        else res();
      };
      requestAnimationFrame(step);
    });
  }, delta, duration);
}

// ---------------------------------------------------------------------------
// Gravador: captura de pantalles CDP (~25 fps a 1080×2400) → MP4
// ---------------------------------------------------------------------------
class Recorder {
  constructor(page, cdp, outBase) {
    this.page = page;
    this.cdp = cdp;
    this.outBase = outBase;
    this.frames = [];
    this.tmp = `${outBase}.frames`;
    this.recording = false;
  }

  async start() {
    rmSync(this.tmp, { recursive: true, force: true });
    mkdirSync(this.tmp, { recursive: true });
    this.recording = true;
    const t0 = Date.now();
    // Captura sense clip (còpia de la superfície ja composta): ràpida i sense
    // frames buits intermitents que dóna el re-render a una altra escala.
    // La resolució 360×800 es puja a 1080×2400 a l'codificar (lanczos).
    this.sizes = [];
    this.suspects = 0;
    this.loop = (async () => {
      let i = 0;
      while (this.recording) {
        try {
          let kept = false;
          for (let attempt = 0; attempt < 3 && !kept; attempt++) {
            const { data } = await this.cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 85 });
            const buf = Buffer.from(data, 'base64');
            const median = this.sizes.length >= 5
              ? [...this.sizes].sort((a, b) => a - b)[Math.floor(this.sizes.length / 2)]
              : 0;
            const limit = median ? Math.max(6000, median * 0.4) : 6000;
            if (buf.length >= limit || attempt === 2) {
              const file = join(this.tmp, `f${String(i).padStart(5, '0')}.jpg`);
              writeFileSync(file, buf);
              this.sizes.push(buf.length);
              if (buf.length < limit) this.suspects += 1;
              this.frames.push({ file, t: Date.now() / 1000 });
              i += 1;
              kept = true;
            } else {
              await sleep(60); // frame buit/partial: es torna a capturar
            }
          }
        } catch { break; } // pàgina/browser tancat
        const next = t0 + i * 45;
        const wait = next - Date.now();
        if (wait > 0) await sleep(wait);
      }
    })();
    await sleep(400); // pre-roll: primer frame estable
  }

  async stop() {
    await sleep(600); // post-roll
    this.recording = false;
    await this.loop;
    await sleep(100);
  }

  async encode(outFile) {
    if (this.frames.length < 2) throw new Error(`Massa pocs frames (${this.frames.length}) per a ${outFile}`);
    // Durades reals entre captures; les pauses estàtiques mantenen l'últim frame.
    const durations = [];
    for (let i = 0; i < this.frames.length - 1; i++) {
      const d = this.frames[i + 1].t - this.frames[i].t;
      durations.push(Math.min(Math.max(Number.isFinite(d) && d > 0 ? d : 0.04, 0.04), 8));
    }
    durations.push(1.0); // última imatge

    const listFile = join(this.tmp, 'list.txt');
    let list = '';
    this.frames.forEach((f, i) => {
      list += `file '${f.file}'\nduration ${durations[i].toFixed(4)}\n`;
    });
    list += `file '${this.frames.at(-1).file}'\n`;
    writeFileSync(listFile, list);

    const res = spawnSync(ffmpegPath, [
      '-y', '-f', 'concat', '-safe', '0', '-i', listFile,
      // Puja de 360×800 (superfície nativa de la captura) a 1080×2400.
      '-vf', 'fps=25,scale=1080:2400:flags=lanczos,unsharp=5:5:0.5:5:5:0.0,format=yuv420p',
      '-c:v', 'libx264', '-preset', 'medium', '-crf', '18',
      '-movflags', '+faststart',
      outFile,
    ], { encoding: 'utf8' });
    if (res.status !== 0) throw new Error(`ffmpeg ha fallat:\n${res.stderr?.slice(-2000)}`);
    if (this.suspects > 0) console.log(`  ⚠ ${this.suspects} frames sospitosos (reintents) a ${outFile}`);
    if (!process.env.KEEP_FRAMES) rmSync(this.tmp, { recursive: true, force: true });
    const secs = durations.reduce((a, b) => a + b, 0);
    console.log(`  ✓ ${outFile}  (${this.frames.length} frames, ~${secs.toFixed(1)} s)`);
  }
}

// ---------------------------------------------------------------------------
// Programa
// ---------------------------------------------------------------------------
async function main() {
  await ensureLibs();
  mkdirSync(OUT_DIR, { recursive: true });

  console.log(`▸ Obrint Chromium contra ${BASE}`);
  const browser = await puppeteer.launch({
    executablePath: await chromium.executablePath(),
    // --disable-gpu: el rasteritzador per programari és més ràpid que SwiftShader
    // per a captures grans (≈70 ms a 1080×2400 en comptes de ≈150 ms).
    args: [...chromium.args, '--disable-gpu'],
    headless: true,
  });
  const page = await browser.newPage();
  await page.setViewport({ width: VW, height: VH, deviceScaleFactor: DSF, isMobile: true, hasTouch: true });
  await page.emulateTimezone('Europe/Madrid');
  page.on('pageerror', (e) => console.log('  [pageerror]', e.message));

  const cdp = await page.createCDPSession();

  // -- Setup (sense gravar) --------------------------------------------------
  console.log('▸ Preparació: dades de demostració a través de la interfície');
  await page.goto(`${BASE}/#/`, { waitUntil: 'networkidle0', timeout: 45000 });
  await waitForText(page, 'Tauler');

  // Apiari 1
  await goto(page, '/apiaris/nou');
  await waitForText(page, 'Nou apiari');
  await fillByLabel(page, 'Nom', 'Apiari de prova');
  await fillByLabel(page, 'Latitud', '41,3851');
  await fillByLabel(page, 'Longitud', '2,1734');
  await fillByLabel(page, 'Observacions', "Dades de demostració per a les gravacions del vídeo.");
  await tapText(page, 'Desar', { selector: 'button', tap: false });
  await waitForText(page, 'Ruscos i nuclis');
  const id1 = await page.evaluate(() => location.hash.match(/apiaris\/([^/]+)/)?.[1]);

  // 8 ruscos alhora (alta múltiple)
  await goto(page, `/ruscos/nou?apiari=${id1}`);
  await waitForText(page, 'Nou rusc');
  await clickSegment(page, "Quants en vols donar d'alta?", 'Diversos');
  await fillByLabel(page, 'Prefix del codi', 'P-');
  await fillByLabel(page, 'Número inicial', '1');
  await fillByLabel(page, 'Quantitat', '8');
  await tapText(page, 'Crear ruscos', { selector: 'button', tap: false });
  await waitForText(page, 'P-01');

  // Apiari 2
  await goto(page, '/apiaris/nou');
  await waitForText(page, 'Nou apiari');
  await fillByLabel(page, 'Nom', 'Apiari de prova 2');
  await fillByLabel(page, 'Latitud', '41,4500');
  await fillByLabel(page, 'Longitud', '2,1000');
  await tapText(page, 'Desar', { selector: 'button', tap: false });
  await waitForText(page, 'Ruscos i nuclis');
  const id2 = await page.evaluate(() => location.hash.match(/apiaris\/([^/]+)/)?.[1]);
  await goto(page, `/ruscos/nou?apiari=${id2}`);
  await waitForText(page, 'Nou rusc');
  await clickSegment(page, "Quants en vols donar d'alta?", 'Diversos');
  await fillByLabel(page, 'Prefix del codi', 'P-');
  await fillByLabel(page, 'Número inicial', '9');
  await fillByLabel(page, 'Quantitat', '4');
  await tapText(page, 'Crear ruscos', { selector: 'button', tap: false });
  await waitForText(page, 'P-12');

  // Reina al rusc P-04
  await goto(page, '/reines');
  await waitForText(page, 'Gestió de reines');
  await selectByLabel(page, 'Selecciona el rusc', 'P-04');
  await waitForText(page, 'Registrar una reina');
  await fillByLabel(page, 'Identificació / marcatge', 'R-04');
  await fillByLabel(page, 'Procedència', 'Criador local (demostració)');
  await fillByLabel(page, 'Línia genètica', 'Línia de prova');
  await selectByLabel(page, 'Color de marcatge', 'Verd');
  await fillByLabel(page, 'Observacions', 'Dades de demostració.');
  await tapText(page, 'Registrar reina', { selector: 'button', tap: false });
  await page.waitForFunction(
    () => [...document.querySelectorAll('button')].some((b) => b.textContent.includes('Registrar reina') && b.disabled),
    { timeout: 10000 },
  );
  console.log('  · reina registrada');

  // Tractament al P-04
  await goto(page, '/tractaments');
  await waitForText(page, 'Tractaments');
  await selectByLabel(page, "Mostrar els tractaments de", 'Apiari de prova');
  await clickSegment(page, "Àmbit d'aplicació", 'Un rusc');
  await selectByLabel(page, 'Rusc tractat', 'P-04');
  await fillByLabel(page, 'Producte', 'Àcid oxàlic');
  try { await selectByLabel(page, 'Contra què', 'Varroa'); } catch { /* valor per defecte */ }
  await fillByLabel(page, 'Dosi', '5 ml per colònia');
  await fillByLabel(page, 'Dies de retirada', '7');
  await fillByLabel(page, 'Observacions', 'Dades de demostració.');
  await tapText(page, 'Registrar tractament', { selector: 'button', tap: false });
  await page.waitForSelector('.status--ok', { timeout: 10000 });
  console.log('  · tractament registrat');

  // Alimentació al P-04
  await goto(page, '/alimentacio');
  await waitForText(page, 'Alimentació');
  await selectByLabel(page, "Mostrar les alimentacions de", 'Apiari de prova');
  await clickSegment(page, "Àmbit d'aplicació", 'Un rusc');
  await selectByLabel(page, 'Rusc alimentat', 'P-04');
  await fillByLabel(page, 'Quantitat', '2');
  await fillByLabel(page, 'Observacions', 'Dades de demostració.');
  await tapText(page, 'Registrar alimentació', { selector: 'button', tap: false });
  await page.waitForSelector('.status--ok', { timeout: 10000 });
  console.log('  · alimentació registrada');

  // Collita a l'apiari 1
  await goto(page, '/collites');
  await waitForText(page, 'Collites');
  await selectByLabel(page, 'Mostrar les collites de', 'Apiari de prova');
  await waitForText(page, 'Registrar una collita');
  await fillByLabel(page, 'Quantitat', '18');
  await fillByLabel(page, 'Observacions', 'Dades de demostració.');
  await tapText(page, 'Registrar collita', { selector: 'button', tap: false });
  await page.waitForSelector('.status--ok', { timeout: 10000 });
  console.log('  · collita registrada');

  // Revisió d'apiari 1 (es gravarà una altra a la clip 04)
  await goto(page, '/revisions');
  await waitForText(page, 'Revisions');
  await selectByLabel(page, 'Apiari', 'Apiari de prova');
  await fillByLabel(page, 'Treballs realitzats', 'Neteja de quadres i revisió general. (demostració)');
  await fillByLabel(page, 'Observacions generals', 'Dades de demostració per a les gravacions.');
  await tapText(page, 'Guardar revisió', { selector: 'button', tap: false });
  await waitForText(page, 'Revisió registrada correctament.');
  console.log('  · revisió registrada');

  // Varietat de força/tipus directament a la base (després, recàrrega de l'app)
  await page.evaluate(async () => {
    const db = await new Promise((res, rej) => {
      const req = indexedDB.open('gestio-apicola-pro');
      req.onsuccess = () => res(req.result);
      req.onerror = () => rej(req.error);
    });
    const byCode = {
      'P-01': { strength: 'strong' }, 'P-02': { strength: 'strong' }, 'P-03': { strength: 'medium' },
      'P-04': { strength: 'strong' }, 'P-05': { strength: 'weak' }, 'P-06': { strength: 'medium' },
      'P-07': { strength: 'under_review' }, 'P-08': { kind: 'nucleus' },
      'P-09': { strength: 'strong' }, 'P-10': { strength: 'medium' },
      'P-11': { strength: 'weak' }, 'P-12': { kind: 'nucleus' },
    };
    await new Promise((res, rej) => {
      const tx = db.transaction('hives', 'readwrite');
      const store = tx.objectStore('hives');
      const get = store.getAll();
      get.onsuccess = () => {
        for (const h of get.result) {
          const patch = byCode[h.code];
          if (patch) store.put({ ...h, ...patch });
        }
      };
      tx.oncomplete = res;
      tx.onerror = () => rej(tx.error);
    });
    db.close();
  });
  await page.reload({ waitUntil: 'networkidle0' });
  await waitForText(page, 'Tauler');
  await goto(page, '/'); // la recàrrega conserva l'últim hash: tornar al tauler
  await waitForText(page, 'Força de les colònies');
  console.log('  · dades preparades i app recarregada');

  // -- Gravacions ------------------------------------------------------------
  const clips = [
    ['01-tauler', 'Tauler: resum de l’explotació i força de les colònies'],
    ['02-llista-apiaris', 'Llista d’apiaris i entrada a la fitxa'],
    ['03-fitxa-rusc', 'Fitxa d’un rusc: dades, reina i historial'],
    ['04-revisio', 'Acció real: registrar una revisió d’apiari'],
    ['05-informes', 'Informes i estadístiques amb filtres'],
    ['06-mapa', 'Mapa offline dels apiaris'],
  ];
  const actions = {
    '01-tauler': async () => {
      await sleep(1200);
      // Filtre d'apiari del tauler: acció real, canvia els comptes a la vista.
      await selectByLabel(page, 'Apiari', 'Apiari de prova');
      await sleep(1700);
      await selectByLabel(page, 'Apiari', 'Tots els apiaris');
      await sleep(900);
      await smoothScroll(page, 1500, 4500);
      await sleep(900);
    },
    '02-llista-apiaris': async () => {
      await tapText(page, 'Apiaris', { selector: '.bottom-nav a' });
      await waitForText(page, 'Apiari de prova 2');
      await sleep(1400);
      await smoothScroll(page, 700, 3000);
      await sleep(800);
      await tapText(page, 'Apiari de prova', { selector: 'a', settle: 700 });
      await waitForText(page, 'Ruscos i nuclis');
      await sleep(1000);
      await smoothScroll(page, 2000, 6000);
      await sleep(900);
    },
    '03-fitxa-rusc': async () => {
      await smoothScroll(page, -2400, 4000);
      await sleep(700);
      try {
        await tapText(page, 'P-04', { selector: 'a', settle: 700 });
      } catch {
        await tapText(page, 'Veure els', { selector: 'a', settle: 700 });
        await waitForText(page, 'P-04');
        await tapText(page, 'P-04', { selector: 'a', settle: 700 });
      }
      await waitForText(page, 'Verd');
      await sleep(1100);
      await smoothScroll(page, 2400, 6500);
      await sleep(1200);
    },
    '04-revisio': async () => {
      await tapText(page, 'Revisions', { selector: '.bottom-nav a' });
      await waitForText(page, 'Registrar una revisió');
      await selectByLabel(page, 'Apiari', 'Apiari de prova');
      await sleep(600);
      await typeByLabel(page, 'Treballs realitzats', 'Comprovació d’entrades i quadre de crisi.', 55);
      await typeByLabel(page, 'Observacions generals', 'Colònies en bon estat. Dades de demostració.', 55);
      await sleep(500);
      await tapText(page, 'Guardar revisió', { selector: 'button', tap: false, settle: 700 });
      await waitForText(page, 'Revisió registrada correctament.');
      await sleep(800);
      await smoothScroll(page, 2600, 6000);
      await sleep(1100);
    },
    '05-informes': async () => {
      await goto(page, '/informes');
      await waitForText(page, 'Informes i estadístiques');
      await sleep(1300);
      await smoothScroll(page, 1500, 5500);
      await sleep(800);
      await smoothScroll(page, 1600, 5500);
      await sleep(900);
    },
    '06-mapa': async () => {
      await goto(page, '/mapa');
      await waitForText(page, 'Apiaris amb ubicació');
      await sleep(3000);
      await smoothScroll(page, 1300, 5500);
      await sleep(3000);
    },
  };

  for (const [name] of clips) {
    console.log(`▸ Gravant ${name}`);
    const rec = new Recorder(page, cdp, join(OUT_DIR, name));
    await rec.start();
    try {
      await actions[name]();
    } finally {
      await rec.stop();
    }
    await rec.encode(join(OUT_DIR, `${name}.mp4`));
  }

  await browser.close();
  console.log(`\nFet. ${clips.length} gravacions a ${OUT_DIR}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
