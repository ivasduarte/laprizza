/**
 * Translations of the restaurant's menu data (names and descriptions of products, categories,
 * allergens, pizza sizes and component types). The API serves this data in one language only,
 * so the front end looks each text up here: a text with no entry, or one the manager has
 * changed since, is shown as the API sent it. Entries are [pt, en]; a lookup works from either
 * side, so data written in English (e.g. component types) is also shown in Portuguese.
 * Allergens use the English terms of Regulation (EU) No 1169/2011, Annex II.
 */
const ENTRIES = [
  // Categories
  ['Pizzas Clássicas', 'Classic Pizzas'],
  ['Pizzas Especiais', 'Special Pizzas'],
  ['Entradas', 'Starters'],
  ['Bebidas', 'Drinks'],
  ['Sobremesas', 'Desserts'],
  ['Ingredientes', 'Ingredients'],
  ['Pizzas', 'Pizzas'],

  // Allergens (EU 1169/2011, Annex II)
  ['Cereais que contêm glúten', 'Cereals containing gluten'],
  ['Crustáceos', 'Crustaceans'],
  ['Ovos', 'Eggs'],
  ['Peixes', 'Fish'],
  ['Amendoins', 'Peanuts'],
  ['Soja', 'Soybeans'],
  ['Leite', 'Milk'],
  ['Frutos de casca rija', 'Nuts'],
  ['Aipo', 'Celery'],
  ['Mostarda', 'Mustard'],
  ['Sementes de sésamo', 'Sesame seeds'],
  ['Dióxido de enxofre e sulfitos', 'Sulphur dioxide and sulphites'],
  ['Tremoço', 'Lupin'],
  ['Moluscos', 'Molluscs'],
  ['Glúten', 'Gluten'],

  // Pizza sizes
  ['Pequena', 'Small'],
  ['Média', 'Medium'],
  ['Familiar', 'Family'],

  // Pizza component types
  ['Massa', 'Base Dough'],
  ['Molho', 'Base Sauce'],
  ['Queijo', 'Cheese'],
  ['Ingredientes extra', 'Topping'],

  // Ingredients
  ['Massa artesanal', 'Artisan dough'],
  ['Ingrediente: massa artesanal.', 'Ingredient: artisan dough.'],
  [
    'Massa com borda recheada de chouriço e queijo',
    'Chouriço and cheese stuffed-crust dough',
  ],
  [
    'Ingrediente: massa com borda recheada de chouriço e queijo.',
    'Ingredient: chouriço and cheese stuffed-crust dough.',
  ],
  ['Massa sem glúten', 'Gluten-free dough'],
  ['Ingrediente: massa sem glúten.', 'Ingredient: gluten-free dough.'],
  ['Molho de tomate', 'Tomato sauce'],
  ['Ingrediente: molho de tomate.', 'Ingredient: tomato sauce.'],
  ['Base de natas', 'Cream base'],
  ['Ingrediente: base de natas.', 'Ingredient: cream base.'],
  ['Base de molho picante', 'Spicy sauce base'],
  ['Ingrediente: base de molho picante.', 'Ingredient: spicy sauce base.'],
  ['Queijo mozzarella', 'Mozzarella cheese'],
  ['Ingrediente: queijo mozzarella.', 'Ingredient: mozzarella cheese.'],
  ['Queijo mozzarella extra', 'Extra mozzarella cheese'],
  [
    'Ingrediente: queijo mozzarella extra.',
    'Ingredient: extra mozzarella cheese.',
  ],
  ['Orégãos', 'Oregano'],
  ['Ingrediente: orégãos.', 'Ingredient: oregano.'],
  ['Cogumelos frescos', 'Fresh mushrooms'],
  ['Ingrediente: cogumelos frescos.', 'Ingredient: fresh mushrooms.'],
  ['Fiambre', 'Ham'],
  ['Ingrediente: fiambre.', 'Ingredient: ham.'],
  ['Pepperoni', 'Pepperoni'],
  ['Ingrediente: pepperoni.', 'Ingredient: pepperoni.'],
  ['Azeitonas', 'Olives'],
  ['Ingrediente: azeitonas.', 'Ingredient: olives.'],
  ['Carne picada à bolonhesa', 'Bolognese minced meat'],
  [
    'Ingrediente: carne picada à bolonhesa.',
    'Ingredient: bolognese minced meat.',
  ],
  ['Atum', 'Tuna'],
  ['Ingrediente: atum.', 'Ingredient: tuna.'],
  ['Cebola', 'Onion'],
  ['Ingrediente: cebola.', 'Ingredient: onion.'],
  ['Pimentos', 'Peppers'],
  ['Ingrediente: pimentos.', 'Ingredient: peppers.'],
  ['Chouriço', 'Chouriço'],
  ['Ingrediente: chouriço.', 'Ingredient: chouriço.'],
  ['Tomate fresco', 'Fresh tomato'],
  ['Ingrediente: tomate fresco.', 'Ingredient: fresh tomato.'],
  ['Espinafres', 'Spinach'],
  ['Ingrediente: espinafres.', 'Ingredient: spinach.'],
  ['Milho', 'Sweetcorn'],
  ['Ingrediente: milho.', 'Ingredient: sweetcorn.'],
  ['Bacon', 'Bacon'],
  ['Ingrediente: bacon.', 'Ingredient: bacon.'],
  ['Molho picante', 'Hot sauce'],
  ['Ingrediente: molho picante.', 'Ingredient: hot sauce.'],
  ['Presunto', 'Cured ham'],
  ['Ingrediente: presunto.', 'Ingredient: cured ham.'],
  ['Rúcula fresca', 'Fresh rocket'],
  ['Ingrediente: rúcula fresca.', 'Ingredient: fresh rocket.'],
  ['Creme balsâmico', 'Balsamic glaze'],
  ['Ingrediente: creme balsâmico.', 'Ingredient: balsamic glaze.'],
  ['Camarão', 'Shrimp'],
  ['Ingrediente: camarão.', 'Ingredient: shrimp.'],
  ['Delícias do mar', 'Crab sticks'],
  ['Ingrediente: delícias do mar.', 'Ingredient: crab sticks.'],
  ['Ananás', 'Pineapple'],
  ['Ingrediente: ananás.', 'Ingredient: pineapple.'],
  ['Natas', 'Cream'],
  ['Ingrediente: natas.', 'Ingredient: cream.'],

  // Classic pizzas
  ['Pizza Margherita', 'Margherita Pizza'],
  [
    'Massa artesanal, molho de tomate, queijo mozzarella e orégãos.',
    'Artisan dough, tomato sauce, mozzarella cheese and oregano.',
  ],
  ['Pizza Funghi', 'Funghi Pizza'],
  [
    'Massa artesanal, molho de tomate, queijo mozzarella, cogumelos frescos e orégãos.',
    'Artisan dough, tomato sauce, mozzarella cheese, fresh mushrooms and oregano.',
  ],
  ['Pizza Prosciutto', 'Prosciutto Pizza'],
  [
    'Massa artesanal, molho de tomate, queijo mozzarella, fiambre e orégãos.',
    'Artisan dough, tomato sauce, mozzarella cheese, ham and oregano.',
  ],
  ['Pizza Prosciutto c/ Cogumelos', 'Prosciutto & Mushroom Pizza'],
  [
    'Massa artesanal, molho de tomate, queijo mozzarella, fiambre, cogumelos frescos e orégãos.',
    'Artisan dough, tomato sauce, mozzarella cheese, ham, fresh mushrooms and oregano.',
  ],
  ['Pizza Pepperoni', 'Pepperoni Pizza'],
  [
    'Massa artesanal, molho de tomate, queijo mozzarella, pepperoni, azeitonas e orégãos.',
    'Artisan dough, tomato sauce, mozzarella cheese, pepperoni, olives and oregano.',
  ],
  ['Pizza Bolonhesa', 'Bolognese Pizza'],
  [
    'Massa artesanal, molho de tomate, queijo mozzarella, carne picada à bolonhesa e orégãos.',
    'Artisan dough, tomato sauce, mozzarella cheese, bolognese minced meat and oregano.',
  ],
  ['Pizza de Atum', 'Tuna Pizza'],
  [
    'Massa artesanal, molho de tomate, queijo mozzarella, atum, cebola, pimentos, azeitonas e orégãos.',
    'Artisan dough, tomato sauce, mozzarella cheese, tuna, onion, peppers, olives and oregano.',
  ],
  ['Pizza de Chouriço', 'Chouriço Pizza'],
  [
    'Massa artesanal, molho de tomate, queijo mozzarella, chouriço e orégãos.',
    'Artisan dough, tomato sauce, mozzarella cheese, chouriço and oregano.',
  ],
  ['Pizza 4 Estações', 'Four Seasons Pizza'],
  [
    'Massa artesanal, molho de tomate, queijo mozzarella, chouriço, pimentos, fiambre, cogumelos e orégãos.',
    'Artisan dough, tomato sauce, mozzarella cheese, chouriço, peppers, ham, mushrooms and oregano.',
  ],
  ['Pizza Vegetariana', 'Vegetarian Pizza'],
  [
    'Massa artesanal, molho de tomate, queijo mozzarella, tomate fresco, espinafres, milho, cogumelos e orégãos.',
    'Artisan dough, tomato sauce, mozzarella cheese, fresh tomato, spinach, sweetcorn, mushrooms and oregano.',
  ],

  // Special pizzas
  ['Pizza da Casa', 'House Pizza'],
  [
    'Massa artesanal, molho de tomate, queijo mozzarella, fiambre, cogumelos, chouriço, bacon e orégãos.',
    'Artisan dough, tomato sauce, mozzarella cheese, ham, mushrooms, chouriço, bacon and oregano.',
  ],
  ['Pizza à Chef', "Chef's Pizza"],
  [
    'Massa artesanal com borda recheada de chouriço e queijo, molho de tomate, mozzarella, chouriço, bacon e orégãos.',
    'Artisan dough with a chouriço and cheese stuffed crust, tomato sauce, mozzarella, chouriço, bacon and oregano.',
  ],
  ['Pizza Diabo', 'Devil Pizza'],
  [
    'Massa artesanal, molho de tomate, extra queijo mozzarella, chouriço, cebola, molho picante e orégãos.',
    'Artisan dough, tomato sauce, extra mozzarella cheese, chouriço, onion, hot sauce and oregano.',
  ],
  ['Pizza Ibérica', 'Iberian Pizza'],
  [
    'Massa artesanal, molho de tomate, queijo mozzarella, presunto, rúcula fresca, creme balsâmico e orégãos.',
    'Artisan dough, tomato sauce, mozzarella cheese, cured ham, fresh rocket, balsamic glaze and oregano.',
  ],
  ['Pizza do Mar', 'Seafood Pizza'],
  [
    'Massa artesanal, molho de tomate, queijo mozzarella, camarão, delícias do mar, ananás e orégãos.',
    'Artisan dough, tomato sauce, mozzarella cheese, shrimp, crab sticks, pineapple and oregano.',
  ],
  ['Pizza Maluca', 'Crazy Pizza'],
  [
    'Massa artesanal, molho de tomate, queijo mozzarella, carne bolonhesa, cogumelos, natas e orégãos.',
    'Artisan dough, tomato sauce, mozzarella cheese, bolognese meat, mushrooms, cream and oregano.',
  ],
  ['Pizza Calzone (Fechada)', 'Calzone Pizza (Folded)'],
  [
    'Massa artesanal dobrada e fechada com molho de tomate, queijo mozzarella, fiambre, chouriço, cogumelos, ananás e orégãos.',
    'Artisan dough folded and sealed with tomato sauce, mozzarella cheese, ham, chouriço, mushrooms, pineapple and oregano.',
  ],
  ['Pizza ao Gosto', 'Build-Your-Own Pizza'],
  [
    'Massa artesanal, molho de tomate, queijo mozzarella e orégãos, com até 4 ingredientes à escolha.',
    'Artisan dough, tomato sauce, mozzarella cheese and oregano, with up to 4 toppings of your choice.',
  ],

  // Starters
  ['Pão de Alho', 'Garlic Bread'],
  ['Base com molho de alho e orégãos.', 'Base with garlic sauce and oregano.'],
  ['Pão de Alho e Bacon', 'Garlic & Bacon Bread'],
  [
    'Base com queijo mozzarella, bacon, molho de alho e orégãos.',
    'Base with mozzarella cheese, bacon, garlic sauce and oregano.',
  ],
  ['Pão de Atum e Camarão', 'Tuna & Shrimp Bread'],
  [
    'Base com queijo mozzarella, atum, camarão, molho de alho e orégãos.',
    'Base with mozzarella cheese, tuna, shrimp, garlic sauce and oregano.',
  ],
  ['Pão c/ Chouriço e Queijo', 'Chouriço & Cheese Bread'],
  [
    'Pão acabado de sair do forno recheado com chouriço fatiado e queijo derretido.',
    'Bread fresh from the oven, filled with sliced chouriço and melted cheese.',
  ],

  // Drinks
  ['Água Mineral sem Gás 0,5L', 'Still Mineral Water 0.5L'],
  ['Água Mineral sem Gás 1,5L', 'Still Mineral Water 1.5L'],
  ['Água mineral natural sem gás.', 'Natural still mineral water.'],
  ['Água Mineral com Gás 25cl', 'Sparkling Mineral Water 25cl'],
  ['Água Mineral com Gás 50cl', 'Sparkling Mineral Water 50cl'],
  ['Água mineral natural gaseificada.', 'Natural sparkling mineral water.'],
  ['Água com Gás de Limão 25cl', 'Lemon Sparkling Water 25cl'],
  ['Água com Gás de Limão 50cl', 'Lemon Sparkling Water 50cl'],
  [
    'Água mineral natural gaseificada com sabor a limão.',
    'Natural sparkling mineral water with lemon flavour.',
  ],
  ['Água com Gás de Maracujá 25cl', 'Passion Fruit Sparkling Water 25cl'],
  ['Água com Gás de Maracujá 50cl', 'Passion Fruit Sparkling Water 50cl'],
  [
    'Água mineral natural gaseificada com sabor a maracujá.',
    'Natural sparkling mineral water with passion fruit flavour.',
  ],
  ['Água Tónica 25cl', 'Tonic Water 25cl'],
  ['Água Tónica 50cl', 'Tonic Water 50cl'],
  [
    'Bebida gaseificada refrescante de quinino.',
    'Refreshing sparkling quinine drink.',
  ],
  ['Refrigerante de Cola Lata', 'Cola Can'],
  ['Refrigerante gaseificado sabor a cola.', 'Cola-flavoured soft drink.'],
  ['Refrigerante de Cola sem Açúcar Lata', 'Sugar-Free Cola Can'],
  [
    'Refrigerante gaseificado sabor a cola sem açúcar.',
    'Sugar-free cola-flavoured soft drink.',
  ],
  ['Refrigerante de Cola 1L', 'Cola 1L'],
  [
    'Refrigerante gaseificado sabor a cola em garrafa de 1 litro.',
    'Cola-flavoured soft drink in a 1-litre bottle.',
  ],
  ['Refrigerante de Cola sem Açúcar 1L', 'Sugar-Free Cola 1L'],
  [
    'Refrigerante gaseificado sabor a cola sem açúcar em garrafa de 1 litro.',
    'Sugar-free cola-flavoured soft drink in a 1-litre bottle.',
  ],
  ['Refrigerante de Laranja 1L', 'Orange Soda 1L'],
  [
    'Refrigerante gaseificado com sabor a laranja em garrafa de 1 litro.',
    'Orange-flavoured soft drink in a 1-litre bottle.',
  ],
  ['Refrigerante de Lima-Limão 1L', 'Lemon-Lime Soda 1L'],
  [
    'Refrigerante gaseificado refrescante de lima-limão em garrafa de 1 litro.',
    'Refreshing lemon-lime soft drink in a 1-litre bottle.',
  ],
  ['Chá Frio 1,5L', 'Iced Tea 1.5L'],
  [
    'Bebida refrescante de chá frio (limão ou pêssego) em garrafa de 1,5 litros.',
    'Refreshing iced tea (lemon or peach) in a 1.5-litre bottle.',
  ],
  ['Fino', 'Small Draught Beer'],
  [
    'Cerveja à pressão servida bem fresca, em copo de fino.',
    'Chilled draught beer in a small glass.',
  ],
  ['Príncipe', 'Medium Draught Beer'],
  [
    'Cerveja à pressão servida bem fresca, em copo príncipe.',
    'Chilled draught beer in a medium glass.',
  ],
  ['Caneca', 'Draught Beer Mug'],
  [
    'Cerveja à pressão servida bem fresca, em caneca.',
    'Chilled draught beer in a mug.',
  ],
  ['Sangria de Maracujá Copo', 'Passion Fruit Sangria (Glass)'],
  [
    'Sangria frutada fresca de maracujá servida ao copo.',
    'Fresh fruity passion fruit sangria by the glass.',
  ],
  ['Sangria de Maracujá 2,5L', 'Passion Fruit Sangria 2.5L'],
  [
    'Sangria frutada fresca de maracujá em jarro de 2,5 litros.',
    'Fresh fruity passion fruit sangria in a 2.5-litre jug.',
  ],
  [
    'Sangria de Espumante de Morango Copo',
    'Strawberry Sparkling Sangria (Glass)',
  ],
  [
    'Sangria de espumante com morangos frescos servida ao copo.',
    'Sparkling wine sangria with fresh strawberries by the glass.',
  ],
  ['Sangria de Espumante de Morango 1L', 'Strawberry Sparkling Sangria 1L'],
  [
    'Sangria de espumante com morangos frescos em jarro de 1 litro.',
    'Sparkling wine sangria with fresh strawberries in a 1-litre jug.',
  ],
  ['Sangria de Espumante de Morango 2,5L', 'Strawberry Sparkling Sangria 2.5L'],
  [
    'Sangria de espumante com morangos frescos em jarro de 2,5 litros.',
    'Sparkling wine sangria with fresh strawberries in a 2.5-litre jug.',
  ],
  ['Refrigerante de Laranja Lata', 'Orange Soda Can'],
  [
    'Refrigerante gaseificado com sabor a laranja.',
    'Orange-flavoured soft drink.',
  ],
  ['Refrigerante de Lima-Limão Lata', 'Lemon-Lime Soda Can'],
  [
    'Refrigerante gaseificado refrescante de lima-limão.',
    'Refreshing lemon-lime soft drink.',
  ],
  ['Chá Frio Lata', 'Iced Tea Can'],
  [
    'Bebida refrescante de chá frio (limão ou pêssego).',
    'Refreshing iced tea (lemon or peach).',
  ],
  ['Néctar de Fruta 20cl', 'Fruit Nectar 20cl'],
  [
    'Néctar de fruta servido fresco (laranja, pêssego ou maçã).',
    'Chilled fruit nectar (orange, peach or apple).',
  ],
  ['Refrigerante de Guaraná Lata', 'Guaraná Soda Can'],
  [
    'Refrigerante gaseificado com sabor a guaraná.',
    'Guaraná-flavoured soft drink.',
  ],
  ['Cerveja Lager 0,33L', 'Lager Beer 0.33L'],
  [
    'Cerveja clara nacional em garrafa ou lata.',
    'Portuguese lager, bottled or canned.',
  ],
  ['Cerveja sem Álcool 0,33L', 'Alcohol-Free Beer 0.33L'],
  ['Cerveja sem álcool fresca.', 'Chilled alcohol-free beer.'],
  ['Sidra de Maçã 0,33L', 'Apple Cider 0.33L'],
  ['Sidra refrescante com sabor a maçã.', 'Refreshing apple cider.'],
  ['Cerveja de Trigo Clara 50cl', 'Wheat Beer 50cl'],
  ['Cerveja artesanal de trigo não filtrada.', 'Unfiltered craft wheat beer.'],
  ['Cerveja de Trigo Escura 50cl', 'Dark Wheat Beer 50cl'],
  [
    'Cerveja de trigo escura com notas maltadas.',
    'Dark wheat beer with malty notes.',
  ],
  ['Cerveja Artesanal Forte 33cl', 'Strong Craft Beer 33cl'],
  [
    'Cerveja loira forte de inspiração belga.',
    'Belgian-style strong blonde beer.',
  ],
  ['Sangria de Maracujá 1L', 'Passion Fruit Sangria 1L'],
  [
    'Sangria frutada fresca de maracujá em jarro de 1 litro.',
    'Fresh fruity passion fruit sangria in a 1-litre jug.',
  ],
  ['Spritz de Laranja', 'Orange Spritz'],
  [
    'Cocktail italiano refrescante de aperitivo de laranja, espumante e água com gás.',
    'Refreshing Italian cocktail of orange aperitif, sparkling wine and soda water.',
  ],
  ['Vinho do Porto Tónico', 'Port & Tonic'],
  [
    'Aperitivo clássico de vinho do Porto branco com água tónica e limão.',
    'Classic aperitif of white Port wine with tonic water and lemon.',
  ],

  // Desserts
  ['Petit Gateau c/ Bola de Gelado', 'Petit Gâteau with Ice Cream'],
  [
    'Bolo quente de chocolate com interior fundente acompanhado de bola de gelado.',
    'Warm chocolate cake with a molten centre, served with a scoop of ice cream.',
  ],
  ['Mousse de Chocolate', 'Chocolate Mousse'],
  ['Mousse cremosa de chocolate.', 'Creamy chocolate mousse.'],
  ['Mousse de Oreo', 'Oreo Mousse'],
  [
    'Mousse doce com pedaços de bolacha Oreo.',
    'Sweet mousse with Oreo biscuit pieces.',
  ],
  ['Cheesecake de Frutos Vermelhos', 'Red Berry Cheesecake'],
  [
    'Cheesecake cremoso com cobertura de frutos vermelhos.',
    'Creamy cheesecake with a red berry topping.',
  ],
  ['Cheesecake de Maracujá', 'Passion Fruit Cheesecake'],
  [
    'Cheesecake suave com calda de maracujá.',
    'Smooth cheesecake with passion fruit sauce.',
  ],
  ['Bolo de Bolacha', 'Biscuit Cake'],
  [
    'Sobremesa tradicional de bolacha embebida em café e creme.',
    'Traditional dessert of biscuits soaked in coffee, layered with cream.',
  ],
  ['Natas do Céu', 'Natas do Céu'],
  [
    'Sobremesa conventual em camadas de bolacha, creme de natas e doce de ovos.',
    'Convent-style dessert layered with biscuit, whipped cream and egg custard.',
  ],
  ['Serradura', 'Serradura'],
  [
    'Sobremesa portuguesa cremosa com natas e bolacha maria ralada.',
    'Creamy Portuguese dessert of whipped cream and crumbled Maria biscuits.',
  ],
];

export const MENU_LANGUAGES = Object.freeze(['pt', 'en']);

const key = (text) =>
  String(text ?? '')
    .replace(/\s+/g, ' ')
    .trim();

// One lookup table per language, filled from both sides of every entry.
const LOOKUP = new Map();
for (const entry of ENTRIES) {
  for (const side of entry) {
    const k = key(side);
    if (!LOOKUP.has(k)) LOOKUP.set(k, entry);
  }
}

const languageIndex = (language) =>
  MENU_LANGUAGES.indexOf(
    String(language ?? '')
      .slice(0, 2)
      .toLowerCase()
  );

/**
 * The menu text in the given language ('pt' / 'en', or a tag such as 'en-GB'). A text with no
 * translation is returned as it is; null and undefined stay as they are.
 */
export function menuText(text, language) {
  if (text === null || text === undefined) return text;
  const index = languageIndex(language);
  const entry = LOOKUP.get(key(text));
  return index >= 0 && entry ? entry[index] : text;
}

/** Every known version of a text (the text itself and its translations), for search. */
export function menuTextVariants(text) {
  const entry = LOOKUP.get(key(text));
  return entry ? [...new Set([String(text), ...entry])] : [String(text ?? '')];
}
