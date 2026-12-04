/** Texts of the 2D floor plan of the kitchen configurations (WEB06 correction). */
export const web06PlanMessages = {
  en: {
    kitchenConfig: {
      plan: {
        title: 'Floor plan',
        dimensions: '{{width}} × {{length}} m',
        help: 'Drag an item from the catalogue onto the floor, or click it to place it in the first free spot. Drag items to move them: the floor turns green where they fit and red where they do not. Click an item to turn it (⟳) or remove it (✕); with the keyboard, the arrow keys move it by 0.5 m, R turns it and Delete removes it. Drag a wall or a corner to resize the kitchen, like a window (the opposite wall stays). Scroll or pinch to zoom, drag the empty floor to move around and double-click to see the whole kitchen again. Small objects (dough trays, ingredient bins) can be put on a work table or a cabinet, and move with it. Drag the small squares of a selected object to resize it; its height is in the status bar. The dark edge is the front; the blue mark is the assembly line.',
        catalog: 'Catalogue',
        addHint:
          'Drag onto the floor plan, or click to place it in the first free spot',
        size: '{{width}} × {{depth}} m',
        ariaLabel: 'Floor plan of the kitchen, {{width}} by {{length}} metres',
        selected: 'Selected: {{name}}',
        noSelection: 'No item selected',
        rotate: 'Turn 90°',
        remove: 'Remove',
        added: '{{name}} added to the kitchen.',
        removed: '{{name}} removed from the kitchen.',
        outside: 'It does not fit there: it would leave the kitchen.',
        overlap: 'It does not fit there: it would overlap another item.',
        noRoom: 'There is no free space in the kitchen for this item.',
        resized: 'Kitchen resized to {{width}} × {{length}} m.',
        objectSize: '{{width}} × {{depth}} m',
        height: 'Height',
        tooHigh:
          'Too high: the object must fit under the {{height}} m ceiling.',
        resize: {
          left: 'Left wall: drag, or use the arrow keys, to change the width',
          right: 'Right wall: drag, or use the arrow keys, to change the width',
          back: 'Back wall: drag, or use the arrow keys, to change the length',
          front:
            'Front wall: drag, or use the arrow keys, to change the length',
          corner: 'Corner: drag to change the width and the length',
          object: 'Drag to resize the object (the opposite side stays)',
        },
        fixJsonFirst:
          'Fix the JSON (valid dimensions and an elements list) to use the floor plan.',
        items: {
          oven: 'Oven',
          'work-table': 'Work table',
          fridge: 'Fridge',
          shelves: 'Shelves',
          cabinet: 'Cabinet',
          'ingredient-bins': 'Ingredient bins',
          'dough-trays': 'Dough trays',
        },
      },
    },
  },
  pt: {
    kitchenConfig: {
      plan: {
        title: 'Planta',
        dimensions: '{{width}} × {{length}} m',
        help: 'Arraste um objeto do catálogo para o chão, ou clique nele para o colocar no primeiro espaço livre. Arraste os objetos para os mover: o chão fica verde onde cabem e vermelho onde não cabem. Clique num objeto para o rodar (⟳) ou remover (✕); com o teclado, as setas movem-no 0,5 m, R roda-o e Delete remove-o. Arraste uma parede ou um canto para redimensionar a cozinha, como uma janela (a parede oposta fica no sítio). Use a roda do rato ou dois dedos para fazer zoom, arraste o chão vazio para se deslocar e faça duplo clique para voltar a ver a cozinha toda. Os objetos pequenos (tabuleiros de massa, caixas de ingredientes) podem ser postos em cima de uma bancada ou de um armário, e mexem-se com ela. Arraste os quadradinhos de um objeto selecionado para o redimensionar; a altura está na barra de estado. A aresta escura é a frente; a marca azul é a linha de montagem.',
        catalog: 'Catálogo',
        addHint:
          'Arraste para a planta, ou clique para o colocar no primeiro espaço livre',
        size: '{{width}} × {{depth}} m',
        ariaLabel: 'Planta da cozinha, {{width}} por {{length}} metros',
        selected: 'Selecionado: {{name}}',
        noSelection: 'Nenhum objeto selecionado',
        rotate: 'Rodar 90°',
        remove: 'Remover',
        added: '{{name}} adicionado à cozinha.',
        removed: '{{name}} removido da cozinha.',
        outside: 'Não cabe aí: sairia da cozinha.',
        overlap: 'Não cabe aí: ficaria sobre outro objeto.',
        noRoom: 'Não há espaço livre na cozinha para este objeto.',
        resized: 'Cozinha redimensionada para {{width}} × {{length}} m.',
        objectSize: '{{width}} × {{depth}} m',
        height: 'Altura',
        tooHigh:
          'Demasiado alto: o objeto tem de caber abaixo do teto de {{height}} m.',
        resize: {
          left: 'Parede esquerda: arraste, ou use as setas, para mudar a largura',
          right:
            'Parede direita: arraste, ou use as setas, para mudar a largura',
          back: 'Parede do fundo: arraste, ou use as setas, para mudar o comprimento',
          front:
            'Parede da frente: arraste, ou use as setas, para mudar o comprimento',
          corner: 'Canto: arraste para mudar a largura e o comprimento',
          object:
            'Arraste para redimensionar o objeto (o lado oposto fica no sítio)',
        },
        fixJsonFirst:
          'Corrija o JSON (dimensões válidas e uma lista de elementos) para usar a planta.',
        items: {
          oven: 'Forno',
          'work-table': 'Bancada de trabalho',
          fridge: 'Frigorífico',
          shelves: 'Prateleiras',
          cabinet: 'Armário',
          'ingredient-bins': 'Caixas de ingredientes',
          'dough-trays': 'Tabuleiros de massa',
        },
      },
    },
  },
};
