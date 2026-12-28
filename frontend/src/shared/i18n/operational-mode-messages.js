/** Texts of the operational mode of the 3D page (BCK17). */
export const operationalModeMessages = {
  en: {
    kitchenConfig: {
      viewer: {
        operational: {
          modeLabel: 'Mode',
          mode: {
            demonstration: 'Demonstration',
            operational: 'Operational',
          },
          hint: {
            demonstration: 'Only plays and simulates. Nothing is recorded.',
            operational:
              'Real pizzas of the active plan. Only what you confirm is recorded.',
          },
          unavailable: {
            loading: 'Loading the active plan…',
            failed: 'The active plan could not be loaded.',
            noActivePlan:
              'There is no active plan. Ask a manager to activate one.',
            noAssemblyLine: 'The active kitchen has no assembly line to show.',
            otherKitchen:
              'The active plan was made for another version of the kitchen. Reload the page or ask a manager for a new plan.',
          },
          blocked: {
            notLoaded: 'You can record progress once the plan is loaded.',
            accelerated: 'Go back to 1× speed to record progress.',
            paused: 'Resume the playback to record progress.',
            blocked:
              'The viewer refused the active plan, so progress cannot be recorded here.',
            unavailable:
              'The viewer is unavailable, so progress cannot be recorded here.',
          },
          title: 'Pizzas in preparation',
          next: 'Next step',
          empty: 'No pizza has been started.',
          waiting_one: '{{count}} pizza of the plan still to start.',
          waiting_other: '{{count}} pizzas of the plan still to start.',
        },
      },
    },
  },
  pt: {
    kitchenConfig: {
      viewer: {
        operational: {
          modeLabel: 'Modo',
          mode: {
            demonstration: 'Demonstração',
            operational: 'Operacional',
          },
          hint: {
            demonstration: 'Só reproduz e simula. Nada fica registado.',
            operational:
              'Pizzas reais do plano ativo. Só fica registado o que confirmar.',
          },
          unavailable: {
            loading: 'A carregar o plano ativo…',
            failed: 'Não foi possível carregar o plano ativo.',
            noActivePlan:
              'Não há plano ativo. Peça a um gestor para ativar um.',
            noAssemblyLine:
              'A cozinha ativa não tem linha de montagem para mostrar.',
            otherKitchen:
              'O plano ativo foi feito para outra versão da cozinha. Recarregue a página ou peça um novo plano a um gestor.',
          },
          blocked: {
            notLoaded: 'Pode registar o progresso quando o plano carregar.',
            accelerated: 'Volte à velocidade 1× para registar o progresso.',
            paused: 'Retome a reprodução para registar o progresso.',
            blocked:
              'O visualizador recusou o plano ativo, por isso não é possível registar o progresso aqui.',
            unavailable:
              'O visualizador está indisponível, por isso não é possível registar o progresso aqui.',
          },
          title: 'Pizzas em preparação',
          next: 'Próximo passo',
          empty: 'Nenhuma pizza foi iniciada.',
          waiting_one: '{{count}} pizza do plano por iniciar.',
          waiting_other: '{{count}} pizzas do plano por iniciar.',
        },
      },
    },
  },
};
