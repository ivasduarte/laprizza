/** Rules of the "perfect pizza" quiz: pure functions, no React (unit tested). */
import { photoKey } from '../catalogue/product-photos.js';
import { PIZZA_PROFILES, QUESTIONS } from './quiz-data.js';

export const QUESTIONS_PER_QUIZ = 7;

/** Fisher-Yates on a copy. `random` returns [0, 1), as Math.random. */
export function shuffle(list, random = Math.random) {
  const result = [...list];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/** A new quiz: some questions of the pool, in random order, each with its options shuffled. */
export const createQuiz = (
  random = Math.random,
  { pool = QUESTIONS, count = QUESTIONS_PER_QUIZ } = {}
) =>
  shuffle(pool, random)
    .slice(0, count)
    .map((question) => ({
      ...question,
      options: shuffle(question.options, random),
    }));

/** The catalogue items that can be a result, each with its profile (one item per profile). */
export const quizCandidates = (items, profiles = PIZZA_PROFILES) =>
  profiles.flatMap((profile) => {
    const item = (items ?? []).find((candidate) =>
      profile.names.includes(photoKey(candidate?.name))
    );
    return item ? [{ profile, item }] : [];
  });

const affinity = (option, profile) =>
  Object.entries(option.traits).reduce(
    (sum, [trait, points]) => sum + points * (profile.traits[trait] ?? 0),
    0
  );

/**
 * How much the answers point to a pizza, compared with random answers to the same questions:
 * (points - mean) / standard deviation. Without it, the pizzas with more traits, or whose traits
 * appear in more of the drawn questions, would win most of the time.
 *
 * @param {Record<string, string>} answers - question id -> option id.
 */
export function pizzaScore(questions, answers, profile) {
  let points = 0;
  let mean = 0;
  let variance = 0;
  for (const question of questions) {
    const values = question.options.map((option) => affinity(option, profile));
    const average = values.reduce((sum, v) => sum + v, 0) / values.length;
    const chosen = question.options.findIndex(
      (option) => option.id === answers[question.id]
    );
    points += chosen < 0 ? average : values[chosen];
    mean += average;
    variance +=
      values.reduce((sum, v) => sum + (v - average) ** 2, 0) / values.length;
  }
  return variance > 0 ? (points - mean) / Math.sqrt(variance) : 0;
}

/** Candidates from the best to the worst match; ties keep the order of PIZZA_PROFILES. */
export const rankPizzas = (questions, answers, candidates) =>
  candidates
    .map((candidate) => ({
      ...candidate,
      score: pizzaScore(questions, answers, candidate.profile),
    }))
    .sort((a, b) => b.score - a.score);
