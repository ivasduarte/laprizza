/** Texts of the public landing page, menu cards, allergen filter, pizza builder, favourites and cart. */
export const customerFlowMessages = {
  en: {
    landing: {
      hero: {
        eyebrow: 'Pizzeria · Porto',
        title: 'Wood-fired artisan pizza, crafted fresh to order',
        lead: 'Slow-proofed dough, rich tomato sauce and fresh toppings, baked hot in our oven. Ready in about {{minutes}} minutes.',
        short: 'Wood-fired pizza, crafted fresh to order.',
        badge: 'Wood-fired · baked to order',
        photoAlt: 'Pepperoni pizza with fresh basil, seen from above',
      },
      signature: {
        title: 'From our menu',
        all: 'See the full menu',
        order: 'Order',
      },
      cta: {
        title: 'Your pizza, your way',
        text: 'Choose a base and a size, pick fresh toppings and we bake it to order. Most pizzas are ready in about {{minutes}} minutes.',
        build: 'Build your own pizza',
        browse: 'Browse the menu',
      },
      visit: {
        title: 'Visit us',
        hours: 'Opening hours',
        closed: 'Closed',
        find: 'Find us',
        map: 'Open in the map',
        newTab: 'opens in a new tab',
        contact: 'Contact',
        phone: 'Phone',
        email: 'Email',
      },
    },
    catalogue: {
      tags: {
        noAllergens: 'No declared allergens',
        contains: 'Contains {{name}}',
        spicy: 'Spicy',
      },
      filters: {
        exclude: 'Hide products with',
        excludeHint:
          'Choose one or more allergens: products that contain any of them are hidden.',
        clear: 'Clear filters',
        showing_one: 'Showing {{shown}} of {{count}} product',
        showing_other: 'Showing {{shown}} of {{count}} products',
        allExcluded:
          'No product matches your filters: every result contains one of the hidden allergens.',
      },
    },
    orders: {
      builder: {
        title: 'Build your {{name}}',
        stepOf: 'Step {{number}} of {{total}}: {{name}}',
        goToStep: 'Go to step {{number}}: {{label}}',
        review: 'Review',
        reviewTitle: 'Review your pizza',
        back: 'Back',
        next: 'Next',
        summary: 'Your pizza',
        estimate: 'Estimated price',
        allergens: 'Allergens so far',
        allergenAdded: 'Now contains: {{names}}.',
        preview: 'Assembly preview',
        previewEmpty: 'Nothing chosen yet.',
        fixSteps: 'Check these steps before adding: {{names}}.',
      },
      favorites: {
        title: 'Your favourite pizzas',
        save: 'Save as favourite',
        saved: 'Saved to favourites',
        remove: 'Remove',
        unavailable:
          'Not available today: a component or the size is no longer on the menu.',
      },
      cartDrawer: {
        open: 'View cart',
        close: 'Close the cart',
        checkout: 'Review and order',
        summary_one: '{{count}} pizza · {{total}}',
        summary_other: '{{count}} pizzas · {{total}}',
      },
    },
  },
  pt: {
    landing: {
      hero: {
        eyebrow: 'Pizzaria · Porto',
        title: 'Pizza artesanal em forno a lenha, feita na hora',
        lead: 'Massa de fermentação lenta, molho de tomate encorpado e ingredientes frescos, cozida bem quente no nosso forno. Pronta em cerca de {{minutes}} minutos.',
        short: 'Pizza em forno a lenha, feita na hora.',
        badge: 'Forno a lenha · cozida na hora',
        photoAlt: 'Pizza de pepperoni com manjericão fresco, vista de cima',
      },
      signature: {
        title: 'Do nosso menu',
        all: 'Ver o menu completo',
        order: 'Encomendar',
      },
      cta: {
        title: 'A sua pizza, à sua maneira',
        text: 'Escolha a base e o tamanho, junte ingredientes frescos e nós cozemos na hora. A maioria das pizzas fica pronta em cerca de {{minutes}} minutos.',
        build: 'Criar a sua pizza',
        browse: 'Ver o menu',
      },
      visit: {
        title: 'Visite-nos',
        hours: 'Horário',
        closed: 'Encerrado',
        find: 'Onde estamos',
        map: 'Abrir no mapa',
        newTab: 'abre num novo separador',
        contact: 'Contactos',
        phone: 'Telefone',
        email: 'Email',
      },
    },
    catalogue: {
      tags: {
        noAllergens: 'Sem alergénios declarados',
        contains: 'Contém {{name}}',
        spicy: 'Picante',
      },
      filters: {
        exclude: 'Esconder produtos com',
        excludeHint:
          'Escolha um ou mais alergénios: os produtos que contenham algum deles ficam escondidos.',
        clear: 'Limpar filtros',
        showing_one: 'A mostrar {{shown}} de {{count}} produto',
        showing_other: 'A mostrar {{shown}} de {{count}} produtos',
        allExcluded:
          'Nenhum produto corresponde aos filtros: todos os resultados contêm um dos alergénios escondidos.',
      },
    },
    orders: {
      builder: {
        title: 'Monte a sua {{name}}',
        stepOf: 'Passo {{number}} de {{total}}: {{name}}',
        goToStep: 'Ir para o passo {{number}}: {{label}}',
        review: 'Revisão',
        reviewTitle: 'Reveja a sua pizza',
        back: 'Voltar',
        next: 'Seguinte',
        summary: 'A sua pizza',
        estimate: 'Preço estimado',
        allergens: 'Alergénios até agora',
        allergenAdded: 'Agora contém: {{names}}.',
        preview: 'Pré-visualização da montagem',
        previewEmpty: 'Ainda não escolheu nada.',
        fixSteps: 'Confirme estes passos antes de adicionar: {{names}}.',
      },
      favorites: {
        title: 'As suas pizzas favoritas',
        save: 'Guardar como favorita',
        saved: 'Guardada nas favoritas',
        remove: 'Remover',
        unavailable:
          'Indisponível hoje: um componente ou o tamanho já não está no menu.',
      },
      cartDrawer: {
        open: 'Ver carrinho',
        close: 'Fechar o carrinho',
        checkout: 'Rever e encomendar',
        summary_one: '{{count}} pizza · {{total}}',
        summary_other: '{{count}} pizzas · {{total}}',
      },
    },
  },
};
