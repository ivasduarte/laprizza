/** Texts of the preparation plan tab of the AI page (WEB11). */
export const web11Messages = {
  en: {
    ai: {
      tabs: {
        preparation: 'Preparation plan',
      },
      prep: {
        operational:
          'These are the real orders of the kitchen. Generating a plan only creates a proposal: orders, executions and stock do not change.',
        inputs: {
          title: 'Data the plan will use',
          intro:
            'The back end reads this data again when it calculates the plan.',
          refresh: 'Refresh',
          readAt: 'Queue read at {{time}}',
        },
        queue: {
          title: 'Waiting queue ({{orders}} orders, {{pizzas}} pizzas)',
          empty: 'There are no pizzas waiting.',
          order: 'Table / order',
          confirmedAt: 'Submitted',
          pizzas: 'Pizzas',
          status: 'Planning',
          doughUnits_one: '{{count}} dough unit',
          doughUnits_other: '{{count}} dough units',
          release: 'released {{time}}',
          plannable: 'Can be planned',
          notPlannable: 'Cannot be planned',
          inActivePlan: 'In the active plan',
          statusUnavailable:
            'It was not possible to check which orders can be planned.',
        },
        kitchen: {
          title: 'Active kitchen',
          configuration: 'Configuration',
          resourceVersion: 'Resource version',
          ruleVersion: 'Timing rules',
          noRules: 'No rules in force',
          noResources: 'This kitchen has no employees or ovens to plan with.',
          resource: 'Resource',
          type: 'Type',
          capacity: 'Capacity',
          availability: 'Availability',
          available: 'Available',
          unavailable: 'Unavailable',
          overrides: 'Availability changes and blocking intervals',
          types: {
            ASSEMBLY_EMPLOYEE: 'Assembly employee',
            OVEN: 'Oven (slots)',
          },
        },
        generateTitle: 'Generate a plan',
        generateIntro:
          'The AI service calculates the assembly and cooking times. The first priority is the total table waiting time, then the gap between the first and last pizza of each table.',
        algorithm: 'Method',
        algorithms: {
          baseline: 'Baseline (arrival order)',
          exhaustive: 'Exhaustive search',
        },
        algorithmHints: {
          baseline: 'Fast: pizzas in the order they were accepted.',
          exhaustive:
            'Tries every order within the time limit. Only useful for a few pizzas.',
        },
        parameters: {
          timeLimitSeconds: 'Time limit (seconds)',
        },
        horizonMinutes: 'Horizon (minutes)',
        horizonHint:
          'Orders that finish after the horizon stay in the plan and are marked.',
        generate: 'Generate plan',
        generating: 'Calculating the plan...',
        state: {
          invalidInput: 'Check the highlighted fields.',
          NO_PENDING_PIZZAS: 'There are no pizzas waiting to be planned.',
          NO_PLANNABLE_PIZZAS: 'None of the waiting orders can be planned now.',
          KITCHEN_CONFIGURATION_NOT_ACTIVE:
            'There is no active kitchen configuration. Activate one first.',
          invalidData:
            'The planning data is incomplete or invalid. No plan was created.',
          searchBudget:
            'The search found no plan within the time limit. Increase the limit or use another method.',
          unavailable:
            'The planning service is unavailable. No plan was created.',
          outcomeUnknown:
            'No answer arrived, so the plan may have been created. Try again: the same request never creates two plans.',
          keyReused: 'This request could not be repeated. Try again.',
          forbidden: 'You do not have permission to generate plans.',
          unauthenticated: 'Your session ended. Log in again.',
          unknown: 'It was not possible to generate the plan.',
        },
        leftOut: {
          title_one: '{{count}} order was left out of the plan',
          title_other: '{{count}} orders were left out of the plan',
          work_already_started: 'Part of the order has already started',
          component_without_preparation_role:
            'It has components without preparation times',
          size_without_timing_rule:
            'The kitchen has no preparation times for the size',
        },
        warnings: {
          title: 'Planning warnings',
          queue_truncated:
            'There are too many orders waiting: only the oldest {{maxOrders}} are planned.',
          available_from:
            '{{resourceId}} is only available {{seconds}} s after the start of the plan.',
          capacity_reduced:
            '{{resourceId}} has only {{slots}} slots available.',
          unavailable: '{{resourceId}} is unavailable and was not used.',
          future_change_not_supported:
            '{{resourceId}} was not used because its availability will change.',
          blocking_interval_not_supported:
            '{{resourceId}} was not used because of a blocking interval.',
          exhaustive_timed_out:
            'The search reached the time limit: this is the best of the {{evaluated}} orders it tried.',
        },
        plan: {
          title: 'Generated plan',
          created_one: 'Plan created with {{count}} pizza.',
          created_other: 'Plan created with {{count}} pizzas.',
          kitchenChanged:
            'The kitchen changed while the plan was calculated: check the versions below.',
          id: 'Plan',
          snapshot: 'Snapshot',
          versions: 'Versions',
          versionsValue: 'Resources v{{resources}} · rules v{{rules}}',
          validUntil: 'Can be confirmed until',
          statuses: {
            PROPOSED: 'Proposed',
            SAVED: 'Saved',
            ACTIVE: 'Active',
            SUPERSEDED: 'Superseded',
          },
        },
      },
    },
    kitchenConfig: {
      planWithActive: 'Plan with the active kitchen',
    },
  },
  pt: {
    ai: {
      tabs: {
        preparation: 'Plano de preparação',
      },
      prep: {
        operational:
          'Estas são as encomendas reais da cozinha. Gerar um plano só cria uma proposta: as encomendas, as execuções e o stock não mudam.',
        inputs: {
          title: 'Dados que o plano vai usar',
          intro: 'O servidor volta a ler estes dados quando calcula o plano.',
          refresh: 'Atualizar',
          readAt: 'Fila lida em {{time}}',
        },
        queue: {
          title: 'Fila de espera ({{orders}} encomendas, {{pizzas}} pizzas)',
          empty: 'Não há pizzas em espera.',
          order: 'Mesa / encomenda',
          confirmedAt: 'Submetida',
          pizzas: 'Pizzas',
          status: 'Planeamento',
          doughUnits_one: '{{count}} unidade de massa',
          doughUnits_other: '{{count}} unidades de massa',
          release: 'disponível desde {{time}}',
          plannable: 'Pode ser planeada',
          notPlannable: 'Não pode ser planeada',
          inActivePlan: 'No plano ativo',
          statusUnavailable:
            'Não foi possível verificar que encomendas podem ser planeadas.',
        },
        kitchen: {
          title: 'Cozinha ativa',
          configuration: 'Configuração',
          resourceVersion: 'Versão dos recursos',
          ruleVersion: 'Regras de tempos',
          noRules: 'Sem regras em vigor',
          noResources:
            'Esta cozinha não tem funcionários nem fornos para planear.',
          resource: 'Recurso',
          type: 'Tipo',
          capacity: 'Capacidade',
          availability: 'Disponibilidade',
          available: 'Disponível',
          unavailable: 'Indisponível',
          overrides: 'Alterações de disponibilidade e intervalos de bloqueio',
          types: {
            ASSEMBLY_EMPLOYEE: 'Funcionário de montagem',
            OVEN: 'Forno (lugares)',
          },
        },
        generateTitle: 'Gerar um plano',
        generateIntro:
          'O serviço de IA calcula os tempos de montagem e de forno. A primeira prioridade é o tempo total de espera das mesas; depois, o intervalo entre a primeira e a última pizza de cada mesa.',
        algorithm: 'Método',
        algorithms: {
          baseline: 'Baseline (ordem de chegada)',
          exhaustive: 'Pesquisa exaustiva',
        },
        algorithmHints: {
          baseline: 'Rápido: pizzas pela ordem em que foram aceites.',
          exhaustive:
            'Experimenta todas as ordens dentro do limite de tempo. Só é útil para poucas pizzas.',
        },
        parameters: {
          timeLimitSeconds: 'Limite de tempo (segundos)',
        },
        horizonMinutes: 'Horizonte (minutos)',
        horizonHint:
          'As encomendas que acabam depois do horizonte ficam no plano e são assinaladas.',
        generate: 'Gerar plano',
        generating: 'A calcular o plano...',
        state: {
          invalidInput: 'Verifique os campos assinalados.',
          NO_PENDING_PIZZAS: 'Não há pizzas em espera para planear.',
          NO_PLANNABLE_PIZZAS:
            'Nenhuma das encomendas em espera pode ser planeada agora.',
          KITCHEN_CONFIGURATION_NOT_ACTIVE:
            'Não há uma configuração de cozinha ativa. Ative uma primeiro.',
          invalidData:
            'Os dados do planeamento estão incompletos ou são inválidos. Nenhum plano foi criado.',
          searchBudget:
            'A pesquisa não encontrou um plano dentro do limite de tempo. Aumente o limite ou use outro método.',
          unavailable:
            'O serviço de planeamento está indisponível. Nenhum plano foi criado.',
          outcomeUnknown:
            'Não chegou resposta, por isso o plano pode ter sido criado. Tente novamente: o mesmo pedido nunca cria dois planos.',
          keyReused: 'Não foi possível repetir este pedido. Tente novamente.',
          forbidden: 'Não tem permissão para gerar planos.',
          unauthenticated: 'A sua sessão terminou. Inicie sessão novamente.',
          unknown: 'Não foi possível gerar o plano.',
        },
        leftOut: {
          title_one: '{{count}} encomenda ficou fora do plano',
          title_other: '{{count}} encomendas ficaram fora do plano',
          work_already_started: 'Parte da encomenda já foi iniciada',
          component_without_preparation_role:
            'Tem componentes sem tempos de preparação',
          size_without_timing_rule:
            'A cozinha não tem tempos de preparação para o tamanho',
        },
        warnings: {
          title: 'Avisos do planeamento',
          queue_truncated:
            'Há demasiadas encomendas em espera: só as {{maxOrders}} mais antigas são planeadas.',
          available_from:
            '{{resourceId}} só está disponível {{seconds}} s depois do início do plano.',
          capacity_reduced:
            '{{resourceId}} só tem {{slots}} lugares disponíveis.',
          unavailable: '{{resourceId}} está indisponível e não foi usado.',
          future_change_not_supported:
            '{{resourceId}} não foi usado porque a sua disponibilidade vai mudar.',
          blocking_interval_not_supported:
            '{{resourceId}} não foi usado por causa de um intervalo de bloqueio.',
          exhaustive_timed_out:
            'A pesquisa atingiu o limite de tempo: esta é a melhor das {{evaluated}} ordens que experimentou.',
        },
        plan: {
          title: 'Plano gerado',
          created_one: 'Plano criado com {{count}} pizza.',
          created_other: 'Plano criado com {{count}} pizzas.',
          kitchenChanged:
            'A cozinha mudou enquanto o plano era calculado: confirme as versões abaixo.',
          id: 'Plano',
          snapshot: 'Snapshot',
          versions: 'Versões',
          versionsValue: 'Recursos v{{resources}} · regras v{{rules}}',
          validUntil: 'Pode ser confirmado até',
          statuses: {
            PROPOSED: 'Proposto',
            SAVED: 'Guardado',
            ACTIVE: 'Ativo',
            SUPERSEDED: 'Substituído',
          },
        },
      },
    },
    kitchenConfig: {
      planWithActive: 'Planear com a cozinha ativa',
    },
  },
};
