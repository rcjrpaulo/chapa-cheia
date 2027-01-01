// Screens in jsdom: what the person types, reads and confirms.
import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { click, fill, openDom, until, wait } from './_dom.js';
import { startApp } from '../src/ui/kit/app.js';
import { product } from '../src/ui/product.js';
import { runPlan } from '../src/ui/plan-runner.js';

const KEY = 'chapa-cheia:data';
let page;
afterEach(() => page?.close());

const memory = (data, { full = () => false } = {}) => {
  const values = new Map(data ? [[KEY, JSON.stringify(data)]] : []);
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => {
      if (full()) throw new Error('QuotaExceededError');
      values.set(key, value);
    },
    removeItem: key => values.delete(key),
  };
};

async function open({ data, route = '', salesOn = false, full } = {}) {
  page = openDom('<div id="app"></div>', { url: `https://example.test/chapa-cheia/app/#/${route}` });
  const config = {
    name: 'Chapa Cheia',
    slug: 'chapa-cheia',
    siteUrl: '/chapa-cheia',
    platform: 'web',
    salesOn,
    price: '24,90',
  };
  return startApp(product, { root: document.getElementById('app'), config, storage: memory(data, { full }) });
}
const text = () => document.querySelector('main').textContent;
const title = expected => until(() => document.querySelector('h1').textContent === expected);
const errors = () => [...document.querySelectorAll('.field-error')].map(e => e.textContent).filter(Boolean);
const toasts = () => document.querySelector('.toast-area')?.textContent ?? '';
const edges = { c1: true, c2: false, l1: false, l2: false };
const PROJECT = {
  id: 'p1',
  name: 'Estante',
  length: 1000,
  width: 600,
  price: 100,
  pieces: [{ id: 'a', name: 'Lado', length: 500, width: 300, quantity: 2, edges }],
};
const withProject = (change = {}) => ({ projects: [{ ...PROJECT, ...change }] });

test('from the empty app to a project with pieces', async () => {
  const app = await open();
  assert.match(text(), /Comece pelo primeiro móvel/);
  click('Novo projeto');
  await title('Novo projeto');
  click('Criar e listar as peças');
  assert.deepEqual(errors(), ['Dê um nome para o projeto. Ex.: armário da cozinha.']);
  fill('Nome do projeto', 'Guarda-roupa');
  fill('Chapa', 'comp2440x1220');
  assert.equal(document.querySelector('[name="length"]').value, '2440');
  assert.equal(document.querySelector('[name="width"]').value, '1220');
  fill('Chapa', '');
  assert.equal(document.querySelector('[name="length"]').value, '2440', 'another size keeps what was there');
  fill('Largura da chapa (mm)', '1200,5');
  fill('Preço da chapa (R$)', '1.234,50');
  click('Criar e listar as peças');
  await title('Guarda-roupa');
  assert.match(text(), /Chapa 2440 × 1200,5 mm · disco 3 mm · refilo 10 mm · sem veio/);
  assert.match(text(), /Nenhuma peça ainda/);
  assert.equal(document.querySelector('.plan-bar'), null);

  click('Adicionar peça');
  assert.equal(errors().length, 3);
  fill('Peça', '<img src=x onerror=alert(1)>');
  fill('Comprimento', '700');
  fill('Largura', '400');
  fill('Quantas', '3');
  click('Marcar ou desmarcar os 4 lados');
  fill('Girar a peça na chapa', 'no');
  click('Adicionar peça');
  assert.match(text(), /<img src=x onerror=alert\(1\)>700 × 400 mm3 unfita C1 C2 L1 L2 · não gira/);
  assert.equal(document.querySelector('main img'), null);
  assert.equal(document.activeElement.name, 'name');
  const [project] = app.store.get().projects;
  assert.deepEqual([project.price, project.width, project.pieces[0].turn], [1234.5, 1200.5, 'no']);
  click('Marcar ou desmarcar os 4 lados');
  click('Marcar ou desmarcar os 4 lados');
  assert.equal(document.querySelectorAll('.sides input:checked').length, 0);
});

test('a piece is edited and deleted only after confirming', async () => {
  const app = await open({ data: withProject(), route: 'peca/p1.a' });
  assert.equal(document.querySelector('[name="length"]').value, '500');
  assert.ok(document.querySelector('.piece-form details').open);
  fill('Quantas', '501');
  click('Salvar');
  assert.equal(errors().length, 1);
  fill('Quantas', '4');
  fill('Girar a peça na chapa', 'yes');
  click('Salvar');
  await title('Estante');
  assert.match(text(), /4 unfita C1 · pode girar/);
  app.go('peca/p1.a');
  await title('Editar peça');
  click('Excluir peça');
  click('Cancelar', document.querySelector('dialog'));
  await wait();
  assert.equal(app.store.get().projects[0].pieces.length, 1);
  click('Excluir peça');
  click('Excluir', document.querySelector('dialog'));
  await title('Estante');
  assert.equal(app.store.get().projects[0].pieces.length, 0);
});

test('the limit of pieces in one project', async () => {
  const many = { ...PROJECT.pieces[0], quantity: 498 };
  const pieces = [many, { ...many, id: 'b', quantity: 1 }];
  const app = await open({ data: withProject({ pieces }), route: 'projeto/p1' });
  fill('Peça', 'x');
  fill('Comprimento', '100');
  fill('Largura', '100');
  fill('Quantas', '2');
  click('Adicionar peça');
  assert.match(toasts(), /Um projeto aceita até 500 peças/);
  assert.equal(app.store.get().projects[0].pieces.length, 2);
  app.go('peca/p1.b');
  await title('Editar peça');
  fill('Quantas', '3');
  click('Salvar');
  assert.equal(app.store.get().projects[0].pieces[1].quantity, 1);
  app.go('colar/p1');
  await title('Colar uma lista');
  fill('Lista de peças', 'a 100x100 x2');
  click('Adicionar 2 peças');
  assert.equal(app.store.get().projects[0].pieces.length, 2);
  app.store.update(state => (state.projects[0].pieces[1].quantity = 3));
  app.go('plano/p1');
  await until(() => /Ainda não dá para calcular/.test(text()));
  assert.match(text(), /Divida em dois projetos/);
});

test('offcuts are kept and taken away', async () => {
  const app = await open({ data: withProject(), route: 'projeto/p1' });
  click('Guardar retalho');
  assert.equal(errors().length, 2);
  fill('Comprimento do retalho', '800');
  fill('Largura do retalho', '300');
  click('Guardar retalho');
  assert.match(text(), /Retalhos que você já tem \(1\)[\s\S]*800 × 300 mm, 1 un/);
  click('Tirar');
  assert.deepEqual(app.store.get().projects[0].offcuts, []);
  const offcut = { length: 100, width: 100, quantity: 1 };
  app.store.update(state => (state.projects[0].offcuts = Array(50).fill(offcut)));
  app.render();
  assert.ok(![...document.querySelectorAll('button')].some(b => b.textContent === 'Guardar retalho'));
});

test('a pasted list is shown before it enters', async () => {
  const app = await open({ data: withProject(), route: 'colar/p1' });
  fill('Lista de peças', 'porta 700x400 x2 C1\nsem medida\nripa 50x40');
  assert.match(text(), /Não entendi 1 linha[\s\S]*Linha 2: "sem medida"[\s\S]*Entendi 3 peças/);
  assert.match(text(), /menor que 10 cm/);
  assert.equal(app.store.get().projects[0].pieces.length, 1);
  fill('Lista de peças', Array(301).fill('a 200x100').join('\n'));
  assert.match(text(), /primeiras 300 linhas/);
  fill('Lista de peças', 'nada');
  assert.ok(!/Entendi/.test(text()));
  fill('Lista de peças', 'porta 700x400 x2 C1');
  click('Adicionar 2 peças');
  await title('Estante');
  assert.match(text(), /Peças \(4\)/);
});

test('the sheet of a project changes, and a project is copied and deleted', async () => {
  const app = await open({ data: withProject(), route: 'projeto/p1' });
  click('Mudar');
  await title('Chapa e corte');
  fill('O material tem veio (desenho de madeira)', true);
  click('Salvar');
  await title('Estante');
  assert.match(text(), /com veio/);
  click('Duplicar projeto');
  await title('Estante (cópia)');
  click('Excluir projeto');
  click('Cancelar', document.querySelector('dialog'));
  await wait();
  click('Excluir projeto');
  click('Excluir', document.querySelector('dialog'));
  await title('Projetos');
  assert.match(text(), /Estante2 peças · chapa 1000 × 600 mm/);
  assert.equal(app.store.get().projects.length, 1);
});

test('with sales on, the fifth project asks for the full version and the saved ones stay usable', async () => {
  const projects = [PROJECT, ...['p2', 'p3', 'p4'].map(id => ({ ...PROJECT, id, name: id === 'p2' ? 'Mesa' : id }))];
  const app = await open({ data: { projects }, salesOn: true });
  assert.match(text(), /A versão gratuita guarda 4 projetos/);
  app.go('novo');
  await title('Novo projeto');
  assert.match(text(), /A versão gratuita/);
  app.go('projeto/p2');
  await title('Mesa');
  click('Duplicar projeto');
  assert.match(toasts(), /A versão gratuita/);
  assert.equal(app.store.get().projects.length, 4);
  fill('Peça', 'x');
  fill('Comprimento', '100');
  fill('Largura', '100');
  click('Adicionar peça');
  assert.equal(app.store.get().projects[1].pieces.length, 2);
});

test('sheets are added, edited and deleted', async () => {
  const app = await open({ route: 'chapas' });
  click('Guardar chapa');
  assert.equal(errors().length, 3);
  fill('Nome da chapa', 'MDF branco');
  fill('Comprimento (mm)', '2750');
  fill('Largura (mm)', '1830');
  fill('Preço (R$)', '219,90');
  click('Guardar chapa');
  assert.match(text(), /MDF branco2750 × 1830 mm · R\$ 219,90/);
  const { id } = app.store.get().boards.at(-1);
  app.go(`chapa/${id}`);
  await title('Editar chapa');
  fill('Largura (mm)', '1840');
  click('Salvar');
  await title('Chapas');
  assert.equal(app.store.get().boards.at(-1).width, 1840);
  app.go(`chapa/${id}`);
  await title('Editar chapa');
  click('Excluir chapa');
  click('Cancelar', document.querySelector('dialog'));
  await wait();
  click('Excluir chapa');
  click('Excluir', document.querySelector('dialog'));
  await title('Chapas');
  assert.equal(app.store.get().boards.length, 3);
  app.store.update(state => (state.boards = []));
  app.go('novo');
  await title('Novo projeto');
  assert.equal(document.querySelector('[name="length"]').value, '2750');
});

/** Keeps what the browser would download. */
function catchFiles() {
  const files = [];
  window.AndroidShell = {
    saveFile: (name, type, content) => files.push([name, type, Buffer.from(content, 'base64')]),
    shareFile: (name, type, content, message) => files.push([name, type, Buffer.from(content, 'base64'), message]),
  };
  return files;
}

test('the sample goes straight to a complete plan', async () => {
  await open();
  click('Ver com um exemplo');
  await until(() => document.querySelector('progress'));
  await until(() => document.querySelector('.sheet svg'));
  assert.match(text(), /Chapas novas2mais 1 retalho seu/);
  // Tape: 31.417 m + 10% = 34.56 m × R$ 1.50 = R$ 51.84; boards: 2 × 289.90 = 579.80.
  assert.match(text(), /34,56 m[\s\S]*R\$ 631,64chapa R\$ 579,80 \+ fita R\$ 51,84/);
  assert.match(text(), /O veio corre na horizontal/);
  assert.equal(document.querySelectorAll('.cut-piece').length, 37);
  click('Ampliar desenho');
  assert.ok(document.querySelector('.drawing').classList.contains('large'));
  click('Reduzir desenho');
  const files = catchFiles();
  click('Baixar PDF');
  click('Compartilhar PDF');
  click('Lista em CSV');
  await until(() => files.length === 3);
  const byName = new Map(files.map(([name, type, content]) => [`${name} ${type}`, content]));
  assert.ok(byName.has('armario-de-cozinha-exemplo-pecas.csv text/csv'));
  assert.equal(
    byName.get('plano-de-corte-armario-de-cozinha-exemplo.pdf application/pdf').subarray(0, 5).toString(),
    '%PDF-'
  );
  const link = [...document.querySelectorAll('a')].find(a => a.textContent === 'Resumo no WhatsApp');
  assert.match(decodeURIComponent(link.href), /wa\.me\/\?text=Plano de corte: Armário/);
});

test('without a share sheet the PDF is downloaded and the person is told what to do', async () => {
  await open({ data: withProject({ tapePrice: 0 }), route: 'plano/p1' });
  await until(() => document.querySelector('.sheet svg'));
  assert.match(text(), /só as chapas/);
  URL.createObjectURL = () => 'blob:x';
  window.HTMLAnchorElement.prototype.click = () => {};
  const button = [...document.querySelectorAll('button')].find(b => b.textContent === 'Compartilhar PDF');
  // The address of the file is released a minute later: without this, the test would wait for it.
  const { setTimeout: original } = globalThis;
  globalThis.setTimeout = (action, delay) => (delay > 10_000 ? 0 : original(action, delay));
  button.click();
  await until(() => /Anexe o arquivo/.test(toasts()));
  globalThis.setTimeout = original;
});

test('the plan is remembered, and what does not fit is listed', async () => {
  const pieces = [{ id: 'a', name: 'Painel', length: 3000, width: 300, quantity: 2 }];
  const app = await open({ data: withProject({ pieces, price: 0 }), route: 'plano/p1' });
  await until(() => /Não couberam/.test(text()));
  assert.match(text(), /2 un Painel \(3000 × 300 mm\)\. Maior que a área útil/);
  assert.equal(document.querySelector('.sheet'), null);
  app.render();
  assert.match(text(), /Não couberam/, 'no second calculation');
});

test('leaving the screen stops the search; only the last plans are kept', async () => {
  const job = (kerf, quantity = 200) => ({
    board: { length: 2750, width: 1850 },
    trim: 10,
    kerf,
    offcuts: [],
    pieces: [{ length: 311, width: 207, quantity, canTurn: true }],
  });
  let shares = 0;
  const stopped = await runPlan(job(3), { onProgress: () => shares++, isWanted: () => false });
  assert.deepEqual([stopped, shares], [null, 1]);
  const { knownPlan } = await import('../src/ui/plan-runner.js');
  for (let i = 0; i <= 20; i++) await runPlan(job(i / 10, 0), { onProgress() {}, isWanted: () => true });
  assert.equal(knownPlan(job(0, 0)), undefined);
  assert.ok(knownPlan(job(2, 0)));

  const app = await open({ data: withProject(), route: 'plano/p1' });
  app.go('');
  await title('Projetos');
  await wait(50);
  assert.equal(document.querySelector('.sheet'), null);
});

test('addresses of deleted records, and a project without pieces', async () => {
  const app = await open({ data: withProject({ pieces: [] }), route: 'projeto/x' });
  for (const route of ['projeto/x', 'plano/x', 'colar/x', 'dados/x', 'peca/p1.zz', 'peca/x.y', 'chapa/x']) {
    app.go(route);
    await wait(5);
    await title('Não encontrado');
    app.go('');
    await title('Projetos');
  }
  app.go('plano/p1');
  await until(() => /Liste as peças do móvel/.test(text()));
});

test('when the device refuses to save, nothing changes and the person is told', async () => {
  let blocked = false;
  const app = await open({ data: withProject(), full: () => blocked });
  blocked = true;
  const stays = async (route, heading, action) => {
    app.go(route);
    await title(heading);
    document.querySelector('.toast-area')?.replaceChildren();
    await action();
    await wait(5);
    assert.match(toasts(), /não deixou salvar/, `${route}`);
    assert.equal(document.querySelector('h1').textContent, heading);
  };
  const confirm = label => {
    click(label);
    click('Excluir', document.querySelector('dialog'));
  };
  await stays('dados/p1', 'Chapa e corte', () => click('Salvar'));
  await stays('peca/p1.a', 'Editar peça', () => click('Salvar'));
  await stays('peca/p1.a', 'Editar peça', () => confirm('Excluir peça'));
  await stays('projeto/p1', 'Estante', () => confirm('Excluir projeto'));
  await stays('projeto/p1', 'Estante', () => click('Duplicar projeto'));
  await stays('projeto/p1', 'Estante', () => {
    fill('Comprimento do retalho', '800');
    fill('Largura do retalho', '300');
    click('Guardar retalho');
  });
  await stays('projeto/p1', 'Estante', () => {
    fill('Peça', 'x');
    fill('Comprimento', '100');
    fill('Largura', '100');
    click('Adicionar peça');
    assert.equal(document.querySelector('.piece-form [name="name"]').value, 'x', 'what was typed stays');
  });
  await stays('colar/p1', 'Colar uma lista', () => {
    fill('Lista de peças', 'a 200x100');
    click('Adicionar 1 peça');
  });
  await stays('chapas', 'Chapas', () => {
    fill('Nome da chapa', 'x');
    fill('Comprimento (mm)', '2000');
    fill('Largura (mm)', '1000');
    click('Guardar chapa');
  });
  await stays('chapa/mdf2750x1850', 'Editar chapa', () => click('Salvar'));
  await stays('chapa/mdf2750x1850', 'Editar chapa', () => confirm('Excluir chapa'));
  blocked = false;
  app.store.update(state => (state.projects = []));
  blocked = true;
  await stays('', 'Projetos', () => click('Ver com um exemplo'));
});
