import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ingredientList } from '../../src/features/catalogue/menu-card-model.js';
import { allergenIcon } from '../../src/shared/ui/allergen-icon.js';
import { menuText } from '../../src/shared/i18n/menu-content.js';
import { messages } from '../../src/shared/i18n/message.js';

describe('Menu card ingredient tags', () => {
  it('splits an ingredient list in Portuguese and in English', () => {
    const pt =
      'Massa artesanal, molho de tomate, queijo mozzarella, fiambre e orégãos.';
    assert.deepEqual(ingredientList(pt), [
      'Massa artesanal',
      'Molho de tomate',
      'Queijo mozzarella',
      'Fiambre',
      'Orégãos',
    ]);
    assert.deepEqual(ingredientList(menuText(pt, 'en')), [
      'Artisan dough',
      'Tomato sauce',
      'Mozzarella cheese',
      'Ham',
      'Oregano',
    ]);
  });

  it('keeps prose as a sentence (long parts or too few parts)', () => {
    assert.equal(
      ingredientList(
        'Massa artesanal dobrada e fechada com molho de tomate, queijo mozzarella, fiambre e orégãos.'
      ),
      null
    );
    assert.equal(
      ingredientList(
        'Massa artesanal, molho de tomate, queijo mozzarella e orégãos, com até 4 ingredientes à escolha.'
      ),
      null
    );
    assert.equal(ingredientList('Mousse cremosa de chocolate.'), null);
    assert.equal(ingredientList(''), null);
    assert.equal(ingredientList(undefined), null);
  });
});

describe('Allergen icons', () => {
  it('gives each of the 14 EU allergens an icon, in Portuguese and English', () => {
    const cases = [
      ['Cereais que contêm glúten', 'Cereals containing gluten', '🌾'],
      ['Crustáceos', 'Crustaceans', '🦐'],
      ['Ovos', 'Eggs', '🥚'],
      ['Peixes', 'Fish', '🐟'],
      ['Amendoins', 'Peanuts', '🥜'],
      ['Soja', 'Soybeans', '🫘'],
      ['Leite', 'Milk', '🥛'],
      ['Frutos de casca rija', 'Nuts', '🌰'],
      ['Aipo', 'Celery', '🥬'],
      ['Mostarda', 'Mustard', '🟡'],
      ['Sementes de sésamo', 'Sesame seeds', '⚪'],
      ['Dióxido de enxofre e sulfitos', 'Sulphur dioxide and sulphites', '🍷'],
      ['Tremoço', 'Lupin', '🫛'],
      ['Moluscos', 'Molluscs', '🦑'],
    ];
    for (const [pt, en, icon] of cases) {
      assert.equal(allergenIcon(pt), icon, pt);
      assert.equal(allergenIcon(en), icon, en);
    }
  });

  it('falls back to the warning sign for an unknown allergen', () => {
    assert.equal(allergenIcon('Kiwi'), '⚠');
    assert.equal(allergenIcon(undefined), '⚠');
  });
});

describe('Menu card texts', () => {
  it('exist in English and Portuguese', () => {
    for (const language of ['en', 'pt']) {
      const { catalogue } = messages[language];
      for (const key of ['ingredients', 'photoSoon', 'loadingMenu', 'orderBar'])
        assert.ok(catalogue[key], `${language} catalogue.${key}`);
    }
  });
});
