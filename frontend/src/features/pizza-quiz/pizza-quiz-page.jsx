import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useGetCatalogue } from '../../api/generated/default/default';
import { can } from '../../shared/auth/permissions.js';
import { usePermissions } from '../../shared/auth/use-can.js';
import { useMenuText } from '../../shared/i18n/use-menu-text.js';
import EmptyState from '../../shared/ui/empty-state.jsx';
import QueryState from '../../shared/ui/entity/query-state.jsx';
import PizzaIllustration from '../../shared/ui/pizza-illustration.jsx';
import MenuCard from '../catalogue/menu-card.jsx';
import { formatPrice } from '../products/use-product-references.js';
import {
  QUESTIONS_PER_QUIZ,
  createQuiz,
  quizCandidates,
  rankPizzas,
} from './quiz-model.js';
import '../../shared/ui/entity/entity.css';
import './pizza-quiz.css';

const RUNNERS_UP = 2;
const itemPath = (item) => `/catalogue?id=${encodeURIComponent(item.id)}`;

/** One question: four big tiles; choosing one goes on to the next question. */
function QuizQuestion({
  question,
  number,
  total,
  chosen,
  headingRef,
  onAnswer,
  onBack,
}) {
  const { t } = useTranslation();
  const text = (id) => t(`quiz.questions.${question.id}.${id}`);
  return (
    <section className="quiz-panel" aria-labelledby="quiz-question">
      <div className="quiz-progress">
        <span id="quiz-progress-text">
          {t('quiz.progress', { number, total })}
        </span>
        <progress
          value={number}
          max={total}
          aria-labelledby="quiz-progress-text"
        />
      </div>
      <h2
        id="quiz-question"
        ref={headingRef}
        tabIndex={-1}
        className="quiz-question"
        aria-describedby="quiz-progress-text"
      >
        {text('text')}
      </h2>
      <ul className="quiz-options">
        {question.options.map((option) => (
          <li key={option.id}>
            <button
              type="button"
              className="quiz-option"
              aria-pressed={chosen === option.id}
              onClick={(event) => {
                // The second click of a double click would answer the next question.
                if (event.detail > 1) return;
                onAnswer(option.id);
              }}
            >
              <span className="quiz-option-emoji" aria-hidden="true">
                {option.emoji}
              </span>
              <span>{text(option.id)}</span>
            </button>
          </li>
        ))}
      </ul>
      {number > 1 && (
        <div className="entity-actions">
          <button type="button" className="ghost small" onClick={onBack}>
            <span aria-hidden="true">←</span> {t('quiz.back')}
          </button>
        </div>
      )}
    </section>
  );
}

function QuizResult({ questions, answers, headingRef, onRestart }) {
  const { t, i18n } = useTranslation();
  const mt = useMenuText();
  const catalogue = useGetCatalogue();
  const canOrder = can(usePermissions(), 'orders:create');
  const [best, ...others] = rankPizzas(
    questions,
    answers,
    quizCandidates(catalogue.data)
  );

  return (
    <section className="quiz-panel" aria-labelledby="quiz-result">
      <h2
        id="quiz-result"
        ref={headingRef}
        tabIndex={-1}
        className="quiz-question"
      >
        {t('quiz.yourPizza')}
      </h2>
      <QueryState query={catalogue}>
        {best ? (
          <>
            <div className="quiz-result">
              <MenuCard
                item={best.item}
                headingLevel={3}
                price={formatPrice(best.item.price, i18n.language)}
                action={
                  <>
                    {canOrder && (
                      <Link className="button small" to="/order">
                        {t('quiz.order')}
                      </Link>
                    )}
                    <Link
                      className="button secondary small"
                      to={itemPath(best.item)}
                      aria-label={`${t('catalogue.view')}: ${mt(best.item.name)}`}
                    >
                      {t('catalogue.view')}
                    </Link>
                  </>
                }
              />
              <div className="quiz-persona">
                <h3>{t(`quiz.results.${best.profile.id}.title`)}</h3>
                <p>{t(`quiz.results.${best.profile.id}.text`)}</p>
                {others.length > 0 && (
                  <>
                    <p className="quiz-also">{t('quiz.alsoYou')}</p>
                    <ul>
                      {others.slice(0, RUNNERS_UP).map(({ item }) => (
                        <li key={item.id}>
                          <Link to={itemPath(item)}>{mt(item.name)}</Link>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
            </div>
            <p className="entity-hint">{t('quiz.disclaimer')}</p>
          </>
        ) : (
          <EmptyState
            text={t('quiz.noResult')}
            action={
              <Link className="button secondary small" to="/catalogue">
                {t('quiz.menu')}
              </Link>
            }
          />
        )}
      </QueryState>
      <div className="entity-actions">
        <button type="button" className="secondary" onClick={onRestart}>
          {t('quiz.restart')}
        </button>
      </div>
    </section>
  );
}

/**
 * "Perfect pizza" quiz: random questions, then the pizza of the catalogue that matches the
 * answers best. It runs in the browser only; the answers are not saved or sent anywhere.
 */
export default function PizzaQuizPage() {
  const { t } = useTranslation();
  // null = intro; otherwise { questions, answers, step }, and step = questions.length is the result.
  const [quiz, setQuiz] = useState(null);
  const headingRef = useRef(null);
  const step = quiz?.step;

  const start = () =>
    setQuiz({ questions: createQuiz(), answers: {}, step: 0 });

  // Each step replaces the content: the focus follows it, so screen readers read the new heading.
  useEffect(() => {
    if (!quiz) return;
    headingRef.current?.focus({ preventScroll: true });
    headingRef.current?.scrollIntoView({ block: 'nearest' });
  }, [quiz?.questions, step]); // eslint-disable-line react-hooks/exhaustive-deps

  const question = quiz?.questions[step];

  return (
    <div className="entity-page quiz-page">
      <header className="entity-header">
        <h1>{t('quiz.title')}</h1>
      </header>

      {!quiz && (
        <section className="quiz-panel quiz-intro">
          <PizzaIllustration seed="quiz" className="quiz-intro-art" />
          <p>{t('quiz.intro', { count: QUESTIONS_PER_QUIZ })}</p>
          <button type="button" onClick={start}>
            {t('quiz.start')}
          </button>
          <p className="entity-hint">{t('quiz.disclaimer')}</p>
        </section>
      )}

      {question && (
        <QuizQuestion
          key={question.id}
          question={question}
          number={step + 1}
          total={quiz.questions.length}
          chosen={quiz.answers[question.id]}
          headingRef={headingRef}
          onAnswer={(optionId) =>
            setQuiz({
              ...quiz,
              answers: { ...quiz.answers, [question.id]: optionId },
              step: step + 1,
            })
          }
          onBack={() => setQuiz({ ...quiz, step: step - 1 })}
        />
      )}

      {quiz && !question && (
        <QuizResult
          questions={quiz.questions}
          answers={quiz.answers}
          headingRef={headingRef}
          onRestart={start}
        />
      )}
    </div>
  );
}
