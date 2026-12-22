/**
 * Texts of the staff dashboard, the readable layout details, the empty states and the
 * 404 / 403 pages (operational polish), merged into `messages`.
 */
export const opsMessages = {
  en: {
    dashboard: {
      title: 'Operations overview',
      unavailable: 'Could not load this figure.',
      stock: {
        label: 'Out-of-stock products',
        none: 'Nothing is running low.',
        low_one: '{{count}} more at the low level',
        low_other: '{{count}} more at the low level',
      },
      kitchen: {
        label: 'Active kitchen layout',
        none: 'None active',
        noneHint: 'The 3D view and planning need one.',
        elements_one: '{{count}} object',
        elements_other: '{{count}} objects',
      },
      menu: {
        label: 'Menu items',
        categories_one: 'in {{count}} category',
        categories_other: 'in {{count}} categories',
      },
      users: {
        label: 'User accounts',
        pending_one: '{{count}} waiting for activation',
        pending_other: '{{count}} waiting for activation',
      },
    },
    kitchenConfig: {
      overview: {
        size: 'Size',
        sizeValue: '{{width}} × {{length}} m, {{height}} m high',
        walls: 'Walls',
        objects: 'Objects',
        none: 'None',
        assemblyLine: 'Assembly line',
        assemblyLinePlaced: 'Placed in this kitchen',
        resources: 'Resources',
        resourcesUnavailable_one: '{{count}} unavailable',
        resourcesUnavailable_other: '{{count}} unavailable',
        steps: 'Preparation steps',
        advanced: 'Advanced',
        advancedHint: 'Technical data of the layout, as stored by the system.',
        export: 'Export JSON',
        types: {
          equipment: 'Equipment',
          decoration: 'Furniture',
          tool: 'Work station',
          'assembly-line': 'Conveyor',
          counter: 'Counter',
          'receiving-platform': 'Receiving platform',
          'crust-dispenser': 'Crust dispenser',
          'conveyor-belt': 'Conveyor belt',
          'robotic-arm': 'Robotic arm',
          'wood-fired-oven': 'Wood-fired oven',
        },
      },
    },
    emptyState: {
      clear: 'Clear search and filters',
    },
    access: {
      notFoundCode: 'Error 404',
      notFoundHint: 'The link may be old, or the address has a typo.',
      deniedCode: 'Error 403',
      deniedHint: 'If you need this page, ask a manager for access.',
      back: 'Go back',
      menu: 'See the menu',
    },
  },
  pt: {
    dashboard: {
      title: 'Resumo da operação',
      unavailable: 'Não foi possível carregar este valor.',
      stock: {
        label: 'Produtos sem stock',
        none: 'Nada está a acabar.',
        low_one: 'mais {{count}} com stock baixo',
        low_other: 'mais {{count}} com stock baixo',
      },
      kitchen: {
        label: 'Disposição de cozinha ativa',
        none: 'Nenhuma ativa',
        noneHint: 'A vista 3D e o planeamento precisam de uma.',
        elements_one: '{{count}} objeto',
        elements_other: '{{count}} objetos',
      },
      menu: {
        label: 'Itens da ementa',
        categories_one: 'em {{count}} categoria',
        categories_other: 'em {{count}} categorias',
      },
      users: {
        label: 'Contas de utilizador',
        pending_one: '{{count}} à espera de ativação',
        pending_other: '{{count}} à espera de ativação',
      },
    },
    kitchenConfig: {
      overview: {
        size: 'Tamanho',
        sizeValue: '{{width}} × {{length}} m, {{height}} m de altura',
        walls: 'Paredes',
        objects: 'Objetos',
        none: 'Nenhum',
        assemblyLine: 'Linha de montagem',
        assemblyLinePlaced: 'Colocada nesta cozinha',
        resources: 'Recursos',
        resourcesUnavailable_one: '{{count}} indisponível',
        resourcesUnavailable_other: '{{count}} indisponíveis',
        steps: 'Passos de preparação',
        advanced: 'Avançado',
        advancedHint:
          'Dados técnicos da disposição, tal como o sistema os guarda.',
        export: 'Exportar JSON',
        types: {
          equipment: 'Equipamento',
          decoration: 'Mobiliário',
          tool: 'Posto de trabalho',
          'assembly-line': 'Tapete',
          counter: 'Bancada',
          'receiving-platform': 'Plataforma de receção',
          'crust-dispenser': 'Dispensador de massa',
          'conveyor-belt': 'Tapete rolante',
          'robotic-arm': 'Braço robótico',
          'wood-fired-oven': 'Forno a lenha',
        },
      },
    },
    emptyState: {
      clear: 'Limpar pesquisa e filtros',
    },
    access: {
      notFoundCode: 'Erro 404',
      notFoundHint: 'O link pode ser antigo, ou o endereço tem um erro.',
      deniedCode: 'Erro 403',
      deniedHint: 'Se precisa desta página, peça acesso a um gestor.',
      back: 'Voltar atrás',
      menu: 'Ver a ementa',
    },
  },
};
