import { describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  PIZZA_PROFILES,
  QUESTIONS,
} from '../../src/features/pizza-quiz/quiz-data.js';
import {
  QUESTIONS_PER_QUIZ,
  createQuiz,
  pizzaScore,
  quizCandidates,
  rankPizzas,
  shuffle,
} from '../../src/features/pizza-quiz/quiz-model.js';
import { messages } from '../../src/shared/i18n/message.js';

const seed = JSON.parse(
  readFileSync(
    new URL('../../../backend/seed/menu.json', import.meta.url),
    'utf8'
  )
);
const menuPizzas = seed.products
  .filter((product) => product.sellable && /^Pizza /.test(product.name))
  .map((product) => ({ id: product._id, name: product.name }));

/** Repeatable random numbers (mulberry32), as a node:test mock. */
function seededRandom(start = 1) {
  let state = start;
  return mock.fn(() => {
    state = (state + 0x6d2b79f5) | 0;
    let x = Math.imul(state ^ (state >>> 15), 1 | state);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  });
}

const POOL = [
  {
    id: 'q1',
    options: [
      { id: 'hot', traits: { spicy: 2 } },
      { id: 'calm', traits: { cozy: 2 } },
    ],
  },
  {
    id: 'q2',
    options: [
      { id: 'fire', traits: { spicy: 1 } },
      { id: 'sofa', traits: { cozy: 1 } },
    ],
  },
];
const DEVIL = { id: 'devil', names: ['diabo'], traits: { spicy: 3 } };
const FUNGHI = { id: 'funghi', names: ['funghi'], traits: { cozy: 1 } };

describe('Pizza quiz: questions', () => {
  it('shuffles a copy with the given random source', () => {
    const list = [1, 2, 3];
    const random = mock.fn(() => 0);
    assert.deepEqual(shuffle(list, random), [2, 3, 1]);
    assert.equal(random.mock.callCount(), 2);
    assert.deepEqual(list, [1, 2, 3]);
  });

  it('draws different questions of the pool, each with all its options', () => {
    const quiz = createQuiz(seededRandom());
    assert.equal(quiz.length, QUESTIONS_PER_QUIZ);
    assert.equal(new Set(quiz.map((q) => q.id)).size, QUESTIONS_PER_QUIZ);
    for (const question of quiz) {
      const source = QUESTIONS.find((q) => q.id === question.id);
      assert.deepEqual(
        question.options.map((o) => o.id).sort(),
        source.options.map((o) => o.id).sort()
      );
    }
  });

  it('has more questions than a quiz uses, with unique ids and four options each', () => {
    assert.ok(QUESTIONS.length > QUESTIONS_PER_QUIZ);
    assert.equal(new Set(QUESTIONS.map((q) => q.id)).size, QUESTIONS.length);
    for (const { id, options } of QUESTIONS)
      assert.equal(new Set(options.map((o) => o.id)).size, 4, id);
  });
});

describe('Pizza quiz: result', () => {
  it('suggests only pizzas of the catalogue that have a profile', () => {
    const items = [
      { id: '1', name: 'Pizza Diabo' },
      { id: '2', name: 'Pizza ao Gosto' },
      { id: '3', name: 'Água Tónica 25cl' },
    ];
    assert.deepEqual(
      quizCandidates(items).map(({ profile, item }) => [profile.id, item.id]),
      [['devil', '1']]
    );
    assert.deepEqual(quizCandidates(undefined), []);
  });

  it('puts the pizza closest to the answers first', () => {
    const candidates = [DEVIL, FUNGHI].map((profile) => ({
      profile,
      item: {},
    }));
    const winner = (answers) =>
      rankPizzas(POOL, answers, candidates)[0].profile.id;
    assert.equal(winner({ q1: 'hot', q2: 'fire' }), 'devil');
    assert.equal(winner({ q1: 'calm', q2: 'sofa' }), 'funghi');
  });

  it('does not favour a pizza for having more trait points', () => {
    const answers = { q1: 'hot', q2: 'fire' };
    const mild = { ...DEVIL, traits: { spicy: 1 } };
    assert.ok(
      Math.abs(
        pizzaScore(POOL, answers, DEVIL) - pizzaScore(POOL, answers, mild)
      ) < 1e-9
    );
  });

  it('is neutral without answers or when no question is about the pizza', () => {
    assert.equal(pizzaScore(POOL, {}, DEVIL), 0);
    assert.equal(
      pizzaScore(POOL, { q1: 'hot' }, { ...DEVIL, traits: { sea: 3 } }),
      0
    );
  });

  it('every pizza of the menu can win, and none dominates (random answers)', () => {
    const random = seededRandom(7);
    const candidates = quizCandidates(menuPizzas);
    const rounds = 4000;
    const wins = new Map(candidates.map(({ profile }) => [profile.id, 0]));
    for (let i = 0; i < rounds; i += 1) {
      const quiz = createQuiz(random);
      const answers = Object.fromEntries(
        quiz.map((q) => [q.id, q.options[Math.floor(random() * 4)].id])
      );
      const { id } = rankPizzas(quiz, answers, candidates)[0].profile;
      wins.set(id, wins.get(id) + 1);
    }
    for (const [id, count] of wins) {
      assert.ok(count / rounds > 0.01, `${id} almost never wins: ${count}`);
      assert.ok(count / rounds < 0.15, `${id} wins too often: ${count}`);
    }
  });
});

describe('Pizza quiz: content', () => {
  it('has a profile for every pizza of the menu except Pizza ao Gosto', () => {
    const covered = new Set(quizCandidates(menuPizzas).map((c) => c.item.name));
    assert.deepEqual(
      menuPizzas.map((p) => p.name).filter((name) => !covered.has(name)),
      ['Pizza ao Gosto']
    );
    assert.equal(covered.size, PIZZA_PROFILES.length);
  });

  it('has the text of every question, option and result in both languages', () => {
    for (const language of ['en', 'pt']) {
      const { questions, results } = messages[language].quiz;
      assert.deepEqual(
        Object.keys(questions).sort(),
        QUESTIONS.map((q) => q.id).sort()
      );
      for (const { id, options } of QUESTIONS)
        assert.deepEqual(
          Object.keys(questions[id]).sort(),
          ['text', ...options.map((o) => o.id)].sort(),
          `${language}: ${id}`
        );
      assert.deepEqual(
        Object.keys(results).sort(),
        PIZZA_PROFILES.map((p) => p.id).sort()
      );
      for (const [id, result] of Object.entries(results))
        assert.ok(result.title && result.text, `${language}: ${id}`);
    }
  });
});
