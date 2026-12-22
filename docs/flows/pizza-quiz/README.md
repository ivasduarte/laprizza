# Pizza Quiz - Design Diagrams (Mermaid)

Extra feature, outside the backlog: a personality quiz at `/quiz`. The visitor answers random questions and the SPA suggests the pizza of the catalogue that matches the answers best.

It runs in the browser only. The back end, the database and the API contract are unchanged: the quiz reads `GET /catalogue`, like the catalogue page. The answers are not saved or sent.

## Structure

| File | Responsibility |
|---|---|
| `frontend/src/features/pizza-quiz/quiz-data.js` | 14 questions (4 options each, with trait points) and the trait profile of 17 pizzas |
| `frontend/src/features/pizza-quiz/quiz-model.js` | Pure rules: draw the questions, match profiles to the catalogue, score, rank |
| `frontend/src/features/pizza-quiz/pizza-quiz-page.jsx` | Page: intro, one question at a time, result |
| `frontend/src/shared/i18n/quiz-messages.js` | Texts in English and Portuguese |
| `frontend/src/features/registry.js` | Public page `pizza-quiz`, menu section `menu` |
| `frontend/src/features/home/public-landing.jsx` | Invitation on the logged-out home page |

## Flow

```mermaid
sequenceDiagram
    autonumber
    actor V as Visitor
    participant P as PizzaQuizPage
    participant M as quiz-model.js
    participant A as Back-end API

    V->>P: Start the quiz
    P->>M: createQuiz()
    M-->>P: 7 of the 14 questions, options shuffled
    loop each question
        V->>P: Choose an option (or go back)
        P->>P: Save the answer, next step, focus the heading
    end
    P->>A: GET /catalogue
    alt request failed
        P-->>V: Error with "Try again"
    else catalogue received
        A-->>P: Active and sellable products
        P->>M: quizCandidates(items)
        M-->>P: Pizzas with a profile
        P->>M: rankPizzas(questions, answers, candidates)
        M-->>P: Pizzas, best match first
        alt at least one candidate
            P-->>V: Best pizza, persona text and 2 runners-up
        else none on the menu
            P-->>V: Empty state with a link to the menu
        end
    end
```

## Matching

Traits: `classic`, `meaty`, `fresh`, `sea`, `spicy`, `cozy`, `wild`, `fancy`.

```mermaid
flowchart LR
    O["Chosen options<br/>e.g. beach: sea 2"] --> S
    F["Pizza profile<br/>e.g. Pizza do Mar: sea 3, wild 1"] --> S
    S["points = sum of<br/>option trait × profile trait"] --> Z["score = (points - mean) / standard deviation<br/>of random answers to the same questions"]
    Z --> R["Highest score wins<br/>ties: order of PIZZA_PROFILES"]
```

- **Why the score is normalised:** raw points favour the pizzas with more traits, and the traits that appear more often in the drawn questions. With the score above, every pizza can win; a test with random answers requires each one to win between 1% and 15% of the times.
- **Deterministic:** the same questions and answers always give the same pizza. Only the choice of questions and the order are random.

## Rules

- Only products returned by the catalogue can be suggested, so an inactive pizza never appears.
- A pizza is matched to its profile by name (`photoKey`, the same key as the photos), because the API has no such attribute. A new or renamed pizza is not suggested until it has a profile and its texts.
- Pizza ao Gosto has no profile on purpose: the customer chooses its toppings.
- The result does not consider allergens. The page says so, and the card shows the allergens of the pizza.
- "Order" opens `/order` without choosing the pizza, as on the home page. It needs `orders:create`.

## Tests

`frontend/test/features/pizza-quiz.test.js`: drawing of the questions, candidates, ranking, balance of the results, a profile for every pizza of the menu seed, and texts in both languages. The menu and access rules are covered by `navigation.test.js` and `registry-permissions.test.js`.
