// What is stored and the rules of a project.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as rules from '../src/domain/project.js';

const { parseState } = rules;
const SAVED = {
  boards: [{ id: 'b1', name: 'MDF branco 15 mm', length: 2750, width: 1840, price: 219.9 }],
  projects: [
    {
      id: 'p1',
      name: 'Estante',
      length: 2750,
      width: 1840,
      price: 219.9,
      kerf: 3.2,
      trim: 12,
      grain: true,
      tapePrice: 1.2,
      tapeSlack: 15,
      pieces: [
        {
          id: 'a1',
          name: 'Lateral',
          length: 1800,
          width: 300.5,
          quantity: 2,
          turn: 'no',
          edges: { c1: true, c2: false, l1: false, l2: false },
        },
      ],
      offcuts: [{ id: 'o1', length: 800, width: 400, quantity: 1 }],
    },
  ],
};

test('version 1 of the stored data is read exactly as it was saved', () => {
  assert.deepEqual(parseState(JSON.parse(JSON.stringify(SAVED))), SAVED);
});

test('nothing stored, or garbage, becomes an empty and valid state', () => {
  for (const raw of [null, undefined, 5, 'x', [], {}, { boards: 'x', projects: 7 }, { projects: [null, 3, 'a', []] }]) {
    const state = parseState(raw);
    assert.deepEqual(state.projects, []);
    assert.deepEqual(state.boards, rules.DEFAULT_BOARDS);
  }
  assert.deepEqual(parseState({ boards: [] }).boards, [], 'who deleted every sheet keeps the list empty');
  parseState(null).boards[0].name = 'x';
  assert.notEqual(rules.DEFAULT_BOARDS[0].name, 'x');
});

test('a bad record does not take its good neighbours along', () => {
  const good = SAVED.projects[0];
  const { projects, boards } = parseState({
    boards: [{ length: 'a', width: 1 }, { length: 1e9, width: 2 }, SAVED.boards[0]],
    projects: [
      { id: '<b>', name: 7, length: NaN, width: 10, price: -1, kerf: 99, trim: 'x', grain: 'yes', tapeSlack: Infinity },
      {
        ...good,
        extra: 1,
        pieces: [
          { length: 5, width: 100 },
          { length: 100 },
          { id: 'a1', length: 100.26, width: 50, quantity: 2.6, turn: 'x', edges: 'y' },
          good.pieces[0],
          { ...good.pieces[0], id: 9, quantity: 1e7 },
        ],
        offcuts: [{ length: 1, width: 1 }, good.offcuts[0], { length: 50, width: 50, quantity: 9999 }],
      },
    ],
  });
  assert.deepEqual(boards, SAVED.boards);
  const { id, name, length, width, price, kerf, trim, grain, tapeSlack } = projects[0];
  assert.deepEqual(
    [id, name, length, width, price, kerf, trim, grain, tapeSlack],
    ['r1', '7', 2750, 1850, 0, 3, 10, false, 10]
  );
  const [loose, kept, renamed] = projects[1].pieces;
  assert.ok(!('extra' in projects[1]));
  assert.deepEqual(loose, {
    id: 'a1',
    name: 'Peça',
    length: 100.3,
    width: 50,
    quantity: 3,
    turn: 'auto',
    edges: { c1: false, c2: false, l1: false, l2: false },
  });
  assert.equal(kept.id, 'r1', 'a repeated identifier is replaced');
  assert.equal(kept.name, 'Lateral');
  assert.deepEqual([renamed.id, renamed.quantity], ['r2', 1]);
  assert.deepEqual(
    projects[1].offcuts.map(offcut => offcut.quantity),
    [1, 1]
  );
});

test('the number of offcuts is limited and names are cleaned', () => {
  const offcuts = Array.from({ length: 60 }, () => ({ length: 100, width: 100, quantity: 1 }));
  const [project] = parseState({ projects: [{ name: `  a\u0000${'b'.repeat(99)}`, offcuts }] }).projects;
  assert.equal(project.offcuts.length, rules.MAX_OFFCUTS);
  assert.equal(new Set(project.offcuts.map(({ id }) => id)).size, rules.MAX_OFFCUTS);
  assert.equal(project.name.length, 60);
  assert.equal(parseState({ projects: [{}] }).projects[0].name, 'Projeto sem nome');
  assert.equal(parseState({ boards: [{ length: 500, width: 500 }] }).boards[0].name, 'Chapa');
});

test('grain: the piece follows the project unless it says otherwise', () => {
  const can = (turn, grain) => rules.canTurn({ turn }, { grain });
  assert.deepEqual([can('auto', true), can('yes', true), can('no', true)], [false, true, false]);
  assert.deepEqual([can('auto', false), can('yes', false), can('no', false)], [true, true, false]);
  const { pieces, board, offcuts } = rules.toJob(SAVED.projects[0]);
  assert.deepEqual(pieces, [{ length: 1800, width: 300.5, quantity: 2, canTurn: false }]);
  assert.deepEqual([board, offcuts], [{ length: 2750, width: 1840 }, [{ length: 800, width: 400, quantity: 1 }]]);
});

test('the forms explain what is wrong', () => {
  assert.deepEqual(rules.pieceErrors({ name: 'a', length: 10, width: 6000, quantity: 500 }), {});
  assert.deepEqual(rules.pieceErrors({ name: '', length: 9.9, width: null, quantity: 0 }), {
    name: 'Dê um nome para a peça. Ex.: porta.',
    length: 'Informe um número entre 10 e 6000 mm.',
    width: 'Informe um número entre 10 e 6000 mm.',
    quantity: 'Informe um número entre 1 e 500.',
  });
  assert.deepEqual(rules.offcutErrors({ length: 30, width: 29, quantity: 51 }), {
    width: 'Informe um número entre 30 e 6000 mm.',
    quantity: 'Informe um número entre 1 e 50.',
  });
  assert.deepEqual(rules.boardErrors({ name: '', length: 2750, width: 1850, price: -1 }), {
    name: 'Dê um nome para a chapa.',
    price: 'Informe um número entre 0 e 100000 reais.',
  });
  assert.deepEqual(rules.projectErrors({ ...rules.PROJECT_DEFAULTS, name: 'x' }), {});
  assert.deepEqual(rules.projectErrors({ ...rules.PROJECT_DEFAULTS, kerf: 21, tapeSlack: 101 }), {
    name: 'Dê um nome para o projeto. Ex.: armário da cozinha.',
    kerf: 'Informe um número entre 0 e 20 mm.',
    tapeSlack: 'Informe um número entre 0 e 100 %.',
  });
});

test('the sample is a valid project', () => {
  const sample = { ...rules.sampleProject(), id: 'x' };
  assert.deepEqual(parseState({ projects: [sample] }).projects[0], sample);
  assert.equal(rules.countUnits(sample), 37); // 6 + 3 + 6 + 4 + 6 + 4 + 8
});
