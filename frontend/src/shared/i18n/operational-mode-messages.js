/** Texts of the operational mode of the 3D page (BCK17). */
export const operationalModeMessages = {
  en: {
    kitchenConfig: {
      viewer: {
        contextLost: {
          text: 'The browser stopped the 3D view, so the playback is paused. It continues when the view is back.',
          reload: 'Reload the 3D view',
        },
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
            failed:
              'The active plan or the active kitchen could not be loaded.',
            noActivePlan:
              'There is no active plan. Ask a manager to activate one.',
            noAssemblyLine: 'The active kitchen has no assembly line to show.',
            otherKitchen:
              'The page shows the kitchen of another plan, which is not the active one. Choose the active plan to record progress.',
            noActiveKitchen: 'There is no active kitchen configuration.',
            kitchenReplaced:
              'Another kitchen was activated after the active plan was calculated. Progress cannot be recorded with this plan.',
            resourcesChanged:
              'The kitchen resources changed after the active plan was calculated. Progress cannot be recorded with this plan.',
          },
          blocked: {
            notLoaded: 'You can record progress once the plan is loaded.',
            accelerated: 'Go back to 1× speed to record progress.',
            paused: 'Resume the playback to record progress.',
            blocked:
              'The viewer refused the active plan, so progress cannot be recorded here.',
            unavailable:
              'The viewer is unavailable, so progress cannot be recorded here.',
            notCurrent:
              'The pizza queue on screen is not up to date. You can record progress once it is synchronized again.',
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
        contextLost: {
          text: 'O browser interrompeu a vista 3D, por isso a reprodução está em pausa. Continua quando a vista voltar.',
          reload: 'Recarregar a vista 3D',
        },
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
            failed:
              'Não foi possível carregar o plano ativo ou a cozinha ativa.',
            noActivePlan:
              'Não há plano ativo. Peça a um gestor para ativar um.',
            noAssemblyLine:
              'A cozinha ativa não tem linha de montagem para mostrar.',
            otherKitchen:
              'A página mostra a cozinha de outro plano, que não é a ativa. Escolha o plano ativo para registar o progresso.',
            noActiveKitchen: 'Não há configuração de cozinha ativa.',
            kitchenReplaced:
              'Foi ativada outra cozinha depois de o plano ativo ser calculado. Não é possível registar progresso com este plano.',
            resourcesChanged:
              'Os recursos da cozinha mudaram depois de o plano ativo ser calculado. Não é possível registar progresso com este plano.',
          },
          blocked: {
            notLoaded: 'Pode registar o progresso quando o plano carregar.',
            accelerated: 'Volte à velocidade 1× para registar o progresso.',
            paused: 'Retome a reprodução para registar o progresso.',
            blocked:
              'O visualizador recusou o plano ativo, por isso não é possível registar o progresso aqui.',
            unavailable:
              'O visualizador está indisponível, por isso não é possível registar o progresso aqui.',
            notCurrent:
              'A fila de pizzas no ecrã não está atualizada. Pode registar o progresso quando voltar a ser sincronizada.',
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
