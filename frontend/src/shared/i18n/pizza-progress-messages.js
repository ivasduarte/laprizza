/** Texts to record the progress and completion of a pizza (BCK17, BCK18), in the pizza queue and in the 3D page. */
export const pizzaProgressMessages = {
  en: {
    orders: {
      progress: {
        delay: {
          started: {
            late: 'Started {{minutes}} min late',
            early: 'Started {{minutes}} min early',
            onTime: 'Started on time',
          },
          ended: {
            late: 'Finished {{minutes}} min late',
            early: 'Finished {{minutes}} min early',
            onTime: 'Finished on time',
          },
        },
        state: {
          endAssembly: 'In assembly since {{time}} · {{employee}}',
          startCooking: 'Assembly finished: {{time}} · {{employee}}',
          endCooking: 'Cooking since {{time}} · {{oven}}, slot {{slot}}',
          complete: 'Cooked: {{time}} · {{oven}}, slot {{slot}}',
          completed: 'Ready: {{time}}',
        },
        action: {
          endAssembly: 'Finish assembly',
          startCooking: 'Start cooking',
          endCooking: 'Finish cooking',
          complete: 'Complete pizza',
        },
        openFor: '{{action}}: pizza no. {{sequence}}, {{pizza}}',
        slot: '{{oven}}, slot {{slot}}',
        chooseSlot: 'Oven and slot',
        noOvens: 'The active kitchen has no ovens.',
        confirmHint: 'The time and your user are recorded by the server.',
        confirm: 'Confirm',
        outcomeUnknown:
          'There was no answer. You can confirm again: it is recorded only once.',
        recorded: {
          endAssembly: 'End of assembly recorded.',
          startCooking: 'Start of cooking recorded.',
          endCooking: 'End of cooking recorded.',
          complete: 'Pizza completed.',
        },
        errors: {
          PIZZA_NOT_FOUND: 'This pizza no longer exists.',
          PIZZA_NOT_STARTED: 'This pizza has not been started.',
          EXECUTION_MISMATCH:
            'The preparation of this pizza has changed. Check its state.',
          EXECUTION_CHANGED:
            'Someone else has just updated this pizza. Check its state.',
          ASSEMBLY_ALREADY_ENDED: 'The assembly has already ended.',
          ASSEMBLY_NOT_ENDED: 'The assembly has not ended yet.',
          COOKING_ALREADY_STARTED: 'The cooking has already started.',
          COOKING_NOT_STARTED: 'The cooking has not started yet.',
          COOKING_ALREADY_ENDED: 'The cooking has already ended.',
          INVALID_CHRONOLOGY:
            'This step cannot be earlier than the previous one. Try again in a moment.',
          COOKING_NOT_IN_ACTIVE_PLAN:
            'This pizza is not in the active plan. Ask a manager for a new plan.',
          KITCHEN_CONFIGURATION_MISMATCH:
            'The kitchen has changed since the active plan. Ask a manager for a new plan.',
          OVEN_NOT_FOUND: 'This oven is not in the active kitchen.',
          OVEN_UNAVAILABLE: 'This oven is not available now.',
          OVEN_SLOT_NOT_FOUND: 'The oven does not have this slot.',
          OVEN_SLOT_UNAVAILABLE: 'This oven slot is not available now.',
          OVEN_SLOT_OCCUPIED:
            'Another pizza is in this oven slot. Choose another one.',
          IDEMPOTENCY_KEY_REUSED:
            'This confirmation was already used with other data. Check the state of the pizza.',
          PIZZA_ALREADY_COMPLETED: 'This pizza is already completed.',
          ACTIVITIES_NOT_FINISHED:
            'The assembly and the cooking must end before the pizza is completed.',
          ORDER_NOT_IN_PREPARATION:
            'The order of this pizza is not in preparation.',
          EXECUTION_NOT_RECORDED:
            'This pizza was started without a record, so it cannot be completed.',
        },
      },
    },
  },
  pt: {
    orders: {
      progress: {
        delay: {
          started: {
            late: 'Começou com {{minutes}} min de atraso',
            early: 'Começou {{minutes}} min antes do previsto',
            onTime: 'Começou à hora prevista',
          },
          ended: {
            late: 'Terminou com {{minutes}} min de atraso',
            early: 'Terminou {{minutes}} min antes do previsto',
            onTime: 'Terminou à hora prevista',
          },
        },
        state: {
          endAssembly: 'Em montagem desde {{time}} · {{employee}}',
          startCooking: 'Montagem terminada: {{time}} · {{employee}}',
          endCooking: 'No forno desde {{time}} · {{oven}}, posição {{slot}}',
          complete: 'Cozida: {{time}} · {{oven}}, posição {{slot}}',
          completed: 'Pronta: {{time}}',
        },
        action: {
          endAssembly: 'Terminar montagem',
          startCooking: 'Iniciar cozedura',
          endCooking: 'Terminar cozedura',
          complete: 'Concluir pizza',
        },
        openFor: '{{action}}: pizza n.º {{sequence}}, {{pizza}}',
        slot: '{{oven}}, posição {{slot}}',
        chooseSlot: 'Forno e posição',
        noOvens: 'A cozinha ativa não tem fornos.',
        confirmHint: 'A hora e o seu utilizador são registados pelo servidor.',
        confirm: 'Confirmar',
        outcomeUnknown:
          'Não houve resposta. Pode confirmar outra vez: só fica registado uma vez.',
        recorded: {
          endAssembly: 'Fim da montagem registado.',
          startCooking: 'Início da cozedura registado.',
          endCooking: 'Fim da cozedura registado.',
          complete: 'Pizza concluída.',
        },
        errors: {
          PIZZA_NOT_FOUND: 'Esta pizza já não existe.',
          PIZZA_NOT_STARTED: 'Esta pizza ainda não foi iniciada.',
          EXECUTION_MISMATCH:
            'A preparação desta pizza mudou. Verifique o estado.',
          EXECUTION_CHANGED:
            'Outra pessoa acabou de atualizar esta pizza. Verifique o estado.',
          ASSEMBLY_ALREADY_ENDED: 'A montagem já terminou.',
          ASSEMBLY_NOT_ENDED: 'A montagem ainda não terminou.',
          COOKING_ALREADY_STARTED: 'A cozedura já começou.',
          COOKING_NOT_STARTED: 'A cozedura ainda não começou.',
          COOKING_ALREADY_ENDED: 'A cozedura já terminou.',
          INVALID_CHRONOLOGY:
            'Este passo não pode ser anterior ao passo anterior. Tente novamente dentro de instantes.',
          COOKING_NOT_IN_ACTIVE_PLAN:
            'Esta pizza não está no plano ativo. Peça um novo plano a um gestor.',
          KITCHEN_CONFIGURATION_MISMATCH:
            'A cozinha mudou desde o plano ativo. Peça um novo plano a um gestor.',
          OVEN_NOT_FOUND: 'Este forno não está na cozinha ativa.',
          OVEN_UNAVAILABLE: 'Este forno não está disponível agora.',
          OVEN_SLOT_NOT_FOUND: 'O forno não tem esta posição.',
          OVEN_SLOT_UNAVAILABLE:
            'Esta posição do forno não está disponível agora.',
          OVEN_SLOT_OCCUPIED:
            'Outra pizza ocupa esta posição do forno. Escolha outra.',
          IDEMPOTENCY_KEY_REUSED:
            'Esta confirmação já foi usada com outros dados. Verifique o estado da pizza.',
          PIZZA_ALREADY_COMPLETED: 'Esta pizza já está concluída.',
          ACTIVITIES_NOT_FINISHED:
            'A montagem e a cozedura têm de terminar antes de concluir a pizza.',
          ORDER_NOT_IN_PREPARATION:
            'A encomenda desta pizza não está em preparação.',
          EXECUTION_NOT_RECORDED:
            'Esta pizza foi iniciada sem registo, por isso não pode ser concluída.',
        },
      },
    },
  },
};
