// What a person does in the product, from the empty app to the PDF, in a real Chrome.
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { check, click, content, fill, fits, openApp, openTab } from './support.js';

const HOSTILE = '<img src=x onerror=alert(1)>';
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function downloaded(folder, pattern) {
  for (let i = 0; i < 50; i++) {
    const name = readdirSync(folder).find(file => pattern.test(file));
    if (name && existsSync(join(folder, name))) return readFileSync(join(folder, name));
    await wait(100);
  }
  throw new Error(`No file ${pattern} was downloaded`);
}

const planReady = tab => tab.waitForSelector('.sheet svg', { timeout: 20_000 });

async function createProject(tab, shot) {
  await openApp(tab);
  await shot(tab, 'empty');
  await click(tab, 'Novo projeto');
  await fill(tab, 'Nome do projeto', 'Guarda-roupa');
  await fill(tab, 'Chapa', 'comp2440x1220');
  check('choosing a sheet fills its size', (await tab.$eval('[name="length"]', e => e.value)) === '2440');
  await fill(tab, 'Preço da chapa (R$)', '200,00');
  await shot(tab, 'project-form', { fullPage: true });
  await click(tab, 'Criar e listar as peças');

  await fill(tab, 'Peça', HOSTILE);
  await fill(tab, 'Comprimento', '700');
  await fill(tab, 'Largura', '400');
  await fill(tab, 'Quantas', '2');
  await fill(tab, 'C1 (comprimento)', true);
  await click(tab, 'Adicionar peça');
  check('the piece appears as text', (await content(tab)).includes(HOSTILE));

  await click(tab, 'Colar uma lista');
  await fill(tab, 'Lista de peças', 'porta 715x397 x4 C1 C2 L1 L2\nlinha sem medida\nlateral 72 x 55 cm x4');
  const preview = await content(tab);
  check('the preview shows what was understood', /Entendi 8 peças/.test(preview) && /720 × 550/.test(preview));
  check('and what was not', /Linha 2: "linha sem medida"/.test(preview));
  await shot(tab, 'paste', { fullPage: true });
  await click(tab, 'Adicionar 8 peças');
  await wait(300);
  check('ten pieces in the project', /Peças \(10\)/.test(await content(tab)));
  await shot(tab, 'project');
}

async function readPlan(tab, shot) {
  await click(tab, 'Ver plano de corte');
  await planReady(tab);
  const text = await content(tab);
  // 2 × 700×400 + 4 × 715×397 + 4 × 720×550 = 3.28 m²; one 2440×1220 sheet has 2.98 m².
  check('the plan uses two sheets and shows the cost', /Chapas novas\s+2/.test(text) && /R\$ 400,00/.test(text));
  check('hostile text is not an element', (await tab.$('main img')) === null);
  check('the plan fits in the phone', await fits(tab));
  await shot(tab, 'small-plan', { fullPage: true });
}

async function files(tab, folder) {
  await click(tab, 'Baixar PDF');
  const pdf = await downloaded(folder, /\.pdf$/);
  check('the PDF is complete', pdf.subarray(0, 5).toString() === '%PDF-' && pdf.includes('/Count 4'));
  await click(tab, 'Lista em CSV');
  const csv = (await downloaded(folder, /\.csv$/)).toString('utf8');
  check('the CSV has the pieces', csv.includes('porta;715;397;4;;C1 C2 L1 L2'));
}

async function sample(tab, shot) {
  await openApp(tab);
  await tab.evaluate(() => localStorage.clear());
  await tab.reload({ waitUntil: 'load' });
  await tab.waitForSelector('#app[data-ready="1"]');
  await click(tab, 'Ver com um exemplo');
  await planReady(tab);
  await shot(tab, 'sample-plan');
  await tab.$eval('.sheet:nth-of-type(2)', e => e.scrollIntoView());
  await shot(tab, 'sample-sheet');
  await click(tab, 'Voltar às peças');
  await shot(tab, 'sample-project');
  await openApp(tab, 'chapas');
  await shot(tab, 'boards');
}

/** A long list. The time varies with how busy the machine is, so the limit only catches a search out of control. */
async function longList(tab) {
  await openApp(tab);
  await tab.evaluate(() => {
    const pieces = Array.from({ length: 20 }, (_, i) => ({
      name: `p${i}`,
      length: 200 + ((i * 137) % 900),
      width: 100 + ((i * 71) % 450),
      quantity: 10,
      turn: 'auto',
      edges: {},
    }));
    const key = Object.keys(localStorage).find(name => name.endsWith(':data'));
    localStorage.setItem(key, JSON.stringify({ projects: [{ id: 'big', name: 'Grande', pieces }] }));
  });
  await tab.reload({ waitUntil: 'load' });
  await tab.waitForSelector('#app[data-ready="1"]');
  const started = Date.now();
  await tab.evaluate(() => (location.hash = '#/plano/big'));
  await planReady(tab);
  const elapsed = Date.now() - started;
  check(`200 pieces in ${elapsed} ms`, elapsed < 10_000);
}

/** `shot(tab, name)` saves a screenshot when SHOTS=folder is set. */
export async function productChecks(browser, { shot }) {
  const log = { external: [], errors: [] };
  const tab = await openTab(browser, log);
  const folder = mkdtempSync(join(tmpdir(), 'downloads-'));
  const session = await tab.createCDPSession();
  await session.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: folder });
  const scheme = value => tab.emulateMediaFeatures([{ name: 'prefers-color-scheme', value }]);
  try {
    await scheme('light');
    await createProject(tab, shot);
    await readPlan(tab, shot);
    await files(tab, folder);
    await sample(tab, shot);
    await scheme('dark');
    await sample(tab, (page, name, options) => shot(page, `dark-${name}`, options));
    await longList(tab);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
  check('no error or external request', log.errors.length + log.external.length === 0, log.errors.join(' | '));
}
