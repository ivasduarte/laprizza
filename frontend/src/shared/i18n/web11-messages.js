/** Texts of the preparation plan tab of the AI page and of the plan in the 3D viewer (WEB11). */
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
          constructive: 'Shortest tables first',
          'insertion-local-search': 'Insertion with local search',
          'best-of-both': 'Best of both heuristics',
        },
        algorithmHints: {
          baseline: 'Fast: pizzas in the order they were accepted.',
          exhaustive:
            'Tries every order within the time limit. Only useful for a few pizzas.',
          constructive:
            'Very fast: tables with less work left go first. It can be worse than the arrival order.',
          'insertion-local-search':
            'Improves the arrival order step by step and stops at the first limit it reaches. Never worse than the arrival order.',
          'best-of-both':
            'Runs the two heuristics above, keeps the better plan and says which one won. The limits are for the insertion.',
        },
        parameters: {
          timeLimitSeconds: 'Time limit (seconds)',
          maxEvaluations: 'Evaluation limit',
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
          size_without_preparation_rule:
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
          unavailable_during:
            '{{resourceId}} is unavailable during part of the plan and was only used outside that time.',
          activity_overrun:
            'Pizza {{pizzaId}}: {{activity}} is {{overrunSeconds}} s late, so the plan assumes it ends at the plan origin.',
          fixed_on_unavailable_resource:
            'Pizza {{pizzaId}} is being prepared on {{resourceId}}, which is now unavailable. That work was kept.',
          exhaustive_timed_out:
            'The search reached the time limit: this is the best of the {{evaluated}} orders it tried.',
          search_budget_exhausted:
            'The search used its whole budget: this is the best plan found in {{evaluated}} evaluations.',
        },
        compare: {
          title: 'Compare methods',
          intro:
            'Calculates one plan per method with the same orders and the same kitchen. Nothing is saved: to use a plan, generate it above with the method you choose.',
          methods: 'Methods to compare',
          parameters: {
            timeLimitSeconds: 'Seconds for each search',
            maxEvaluations: 'Evaluations for each insertion',
          },
          run: 'Compare plans',
          running: 'Calculating the plans...',
          summary: 'Result of each method',
          best: 'Best plan: {{methods}}.',
          bestTag: 'Best',
          noBest: 'No method has a feasible plan.',
          notes: 'Warnings of each plan',
          gantt: 'Plans side by side',
          ganttHint:
            'Each employee and oven slot has one line per method, on the same scale. The times are minutes and seconds from the origin of the plans ({{origin}}).',
          employee: 'Employee {{id}}',
          highlight: 'Highlight',
          noHighlight: 'No table',
          started: 'Already started',
          chosen: 'Highlighted table',
          times: 'Times of every pizza',
        },
        details: {
          specialPizza: 'Special pizza',
          origin: 'Plan origin (0 s)',
          search: '{{evaluated}} of {{total}} orders tried',
          evaluated: 'Evaluations: {{evaluated}}',
          localOptimum: 'No single change improves this order.',
          winner: 'Chosen: {{method}} (waiting {{waiting}}, gap {{gap}})',
          notChosen:
            'Not chosen: {{method}} (waiting {{waiting}}, gap {{gap}})',
          tie: 'Both heuristics have the same totals.',
          protectionFallback:
            'The order found would delay an accepted order, so the previous plan order was kept.',
          runtime: 'Calculation time',
          objective: 'Objective, by priority',
          totalWaitingSeconds: 'Total table waiting time',
          totalReadinessGapSeconds: 'Total gap between first and last pizza',
          planFinishSeconds: 'Last pizza ready',
          objectiveHint:
            'The second value only decides between plans with the same total waiting time.',
          noDiagnostics: 'No warnings or problems were reported.',
          blockedTitle: 'The plan is not feasible:',
          blocked: {
            no_employee_available: 'no employee is available to assemble it.',
            no_oven_available: 'no oven is available to cook it.',
          },
          tables: 'Tables',
          tablesHint:
            'Waiting goes from the submission of the order to its last pizza ready. The gap goes from its first to its last pizza ready.',
          firstReady: 'First pizza ready',
          lastReady: 'Last pizza ready',
          waiting: 'Waiting',
          gap: 'Gap',
          completed_one: '{{count}} pizza already ready',
          completed_other: '{{count}} pizzas already ready',
          deadline: 'Accepted until',
          afterHorizon: 'After the horizon',
          activities_one: 'Activities ({{count}} pizza)',
          activities_other: 'Activities ({{count}} pizzas)',
          activitiesHint:
            'In dispatch order. The offsets count from the plan origin; times that overlap are work done in parallel.',
          pizza: 'Table / pizza',
          release: 'Released',
          assembly: 'Assembly',
          cooking: 'Cooking',
          duration: 'Duration',
          slot: '{{oven}}, slot {{slot}}',
          state: 'State',
          states: {
            planned: 'Planned',
            in_progress: 'In progress',
            completed: 'Ready',
          },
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
    viewerPlan: {
      select: 'Preparation plan',
      none: 'No plan',
      restart: 'Play from the start',
      open: 'View this plan in the 3D kitchen',
      details: 'Plan details and metrics',
      clock: 'Planned time: {{time}}',
      special: {
        title: 'Special pizza (simulation)',
        hint: 'Simulates one more pizza in the kitchen. It creates no order, saves no plan and uses no stock.',
        choose: 'Choose...',
        submit: 'Simulate special pizza',
        running: 'Calculating...',
        active: 'Simulation:',
        placement:
          'the special pizza is number {{position}} of {{total}} to be prepared and cooks for {{seconds}} s in {{oven}}, slot {{slot}}.',
        notPlaced: 'the special pizza could not be placed in this plan.',
        leave: 'Leave the simulation',
        short: 'Special',
        overlay: {
          open: 'Special pizza',
          title: 'Special pizza',
          startFrom: 'Start from a pizza of the menu',
          useRecipe: 'Use recipe',
          limits: {
            one: 'choose one',
            upToOne: 'one at most',
            any: 'as many as you like',
          },
          summary: 'Selection:',
          nothing: 'nothing chosen yet',
          noSize: 'no size',
          clear: 'Clear selection',
          order: 'Special Order!',
          orderHint: 'Choose a size and at least a dough first.',
          ordered: 'Special pizza request created (simulation).',
          orderedHint: 'It is not a customer order and has not been sent.',
          bom: 'Valid recipe. Dough units: {{units}}. Ingredients: {{entries}}.',
          toFix: 'Before it can be ordered:',
          removedIngredient: 'Ingredient {{id}}',
          timingFailed:
            'The preparation times of the kitchen could not be read.',
          refused:
            'The recipe of {{name}} cannot be used. The selection did not change:',
          problems: {
            SIZE_REQUIRED: 'Choose a size',
            SIZE_UNAVAILABLE: 'The chosen size is no longer available',
            TOO_FEW: '{{type}} is missing',
            TOO_MANY: '{{type}}: {{max}} at most, not {{names}}',
            DUPLICATE_INGREDIENT: '{{name}} is repeated',
            UNAVAILABLE: '{{name}} is not available',
            NO_PREPARATION_ROLE:
              '{{name}} is of a type that the kitchen has no preparation times for',
            NO_SIZE: '{{name}} is not configured for any size',
            SIZE_NOT_CONFIGURED: '{{name}} is not configured for size {{size}}',
            DOUGH_UNITS_MISSING:
              '{{name}} has no dough units defined for size {{size}}',
            TIMING_NOT_READ:
              'The preparation times of the kitchen were not read yet',
            NO_ACTIVE_KITCHEN: 'There is no active kitchen configuration',
            TIMING_RULE_MISSING:
              'The active kitchen has no preparation times for size {{size}}',
            TIMING_PARAMETER_MISSING:
              'Size {{size}} has no valid preparation time: {{parameter}}',
          },
          parameters: {
            doughBaseSeconds: 'dough assembly, base time',
            doughPerUnitSeconds: 'dough assembly, time per dough unit',
            sauceBaseSeconds: 'sauce assembly, base time',
            saucePerDoughUnitSeconds: 'sauce assembly, time per dough unit',
            perToppingOrCheeseEntrySeconds:
              'assembly, time per topping or cheese',
            baseDurationSeconds: 'cooking, base time',
            perDoughUnitSeconds: 'cooking, time per extra dough unit',
            perToppingEntrySeconds: 'cooking, time per topping',
          },
        },
        options: {
          empty:
            'There is nothing to make a special pizza with: at least one active dough and one pizza with a size are needed.',
          failed: 'The sizes and ingredients could not be loaded.',
          outdated:
            'The sizes and ingredients could not be updated and may have changed.',
        },
        errors: {
          notPlannable: 'This pizza has components without preparation times',
          sizeWithoutRule:
            'The kitchen has no preparation times for this size.',
          invalidData:
            'The planning data is incomplete or invalid, so the pizza could not be simulated.',
          noKitchen:
            'There is no active kitchen configuration. Activate one first.',
          unavailable:
            'The planning service did not answer. Nothing was created: you can try again.',
          invalidInput: 'This pizza is not available in this size.',
          forbidden: 'You do not have permission to simulate pizzas.',
          unauthenticated: 'Your session ended. Log in again.',
          unknown: 'It was not possible to simulate the pizza.',
        },
      },
      simulation: 'Simulation',
      preview:
        'Playback of the plan calculated by the AI. It does not start or record any preparation.',
      outdated: 'This plan does not describe the kitchen as it is now:',
      notFound: 'This plan does not exist.',
      refreshFailed:
        'It was not possible to check whether this plan is still up to date. It may have changed. Trying again shortly.',
      lastChecked: 'Last checked: {{time}}.',
      sceneOutdated:
        'The active kitchen changed after it was loaded here: this is not the current one.',
      loadCurrent: 'Load the current kitchen',
      kitchenUnavailable:
        'The kitchen configuration of this plan could not be loaded, so it cannot be played.',
      kitchenGone:
        'The kitchen configuration of this plan no longer exists, so it cannot be played.',
      versionUnavailable: {
        unknown:
          'This plan does not say which version of "{{name}}" it was calculated with, so it is not shown.',
        resources:
          'This plan was calculated with version {{version}} of the resources of "{{name}}", which is not available. It is not shown with other resources.',
        layout:
          'This plan was calculated with version {{version}} of the layout of "{{name}}", which is not available. It is not shown in another layout.',
        line: 'This plan was calculated with version {{version}} of the assembly line of "{{name}}", which is not available. It is not shown with another one.',
      },
      replan: {
        action: 'Generate a new plan',
        askManager: 'Ask a manager to generate and activate a new plan.',
      },
      moreProblems_one: '(and {{count}} more problem)',
      moreProblems_other: '(and {{count}} more problems)',
      notes: {
        superseded: 'It was replaced by another plan.',
        expired: 'Its time to be confirmed ended.',
        kitchenNotActive:
          'Its kitchen configuration is no longer the active one.',
        resourcesChanged:
          'The kitchen resources changed. The plan is shown with the resources it was calculated with.',
        layoutChanged:
          'The kitchen layout or its assembly line changed. The plan is shown in the layout it was calculated with.',
        layoutUnknown:
          'This plan does not say which layout it was calculated with, so it is shown in the current one.',
        rulesChanged: 'The preparation time rules changed.',
        availabilityChanged: 'The availability of employees or ovens changed.',
      },
      problems: {
        NOT_A_PLAN: 'The plan has no activities.',
        UNSUPPORTED_VERSION:
          'This version of the plan is not supported by the viewer.',
        NOT_OK_STATUS: 'The calculation of the plan did not finish correctly.',
        UNSUPPORTED_TIME_UNIT:
          'The plan uses a time unit that is not supported.',
        INVALID_PLAN_ORIGIN: 'The plan has no valid start time.',
        INFEASIBLE: 'The plan is not feasible, so it cannot be played.',
        VERSION_MISMATCH:
          'The kitchen resources changed since this plan was calculated. Generate a new plan.',
        INVALID_ACTIVITY: 'The plan has an incomplete activity.',
        DUPLICATE_PIZZA: 'Pizza {{pizzaId}} is planned twice.',
        UNKNOWN_PIZZA: 'The data of pizza {{pizzaId}} is missing.',
        REJECTED_PIZZA:
          'Pizza {{pizzaId}} cannot be shown: $t(viewerPlan.rejectReasons.{{reason}}).',
        DISPATCH_MISMATCH:
          'The sequence of the plan does not match its pizzas.',
        INVALID_INTERVAL: 'Pizza {{pizzaId}} has invalid times.',
        BEFORE_RELEASE:
          'Pizza {{pizzaId}} starts before its order was accepted.',
        COOKING_BEFORE_ASSEMBLY:
          'Pizza {{pizzaId}} cooks before it is assembled.',
        UNKNOWN_RESOURCE:
          'The plan uses a resource this kitchen does not have ({{resourceId}}).',
        WRONG_RESOURCE_TYPE:
          'The plan uses {{resourceId}} for the wrong kind of work.',
        INVALID_SLOT:
          'Pizza {{pizzaId}} uses a slot that {{resourceId}} does not have.',
        RESOURCE_CONFLICT:
          '{{resourceId}} is used by two pizzas at the same time.',
        UNMAPPED_RESOURCE: '{{resourceId}} has no object in the 3D kitchen.',
        MISSING_LINE_PART:
          'This kitchen has no complete assembly line (dispenser, platform and conveyor).',
        NO_ROBOTIC_ARM: 'The assembly line has no robotic arm.',
      },
      rejectReasons: {
        INVALID_ID: 'it has no valid id',
        INVALID_GROUP: 'its order group is not valid',
        INVALID_SIZE: 'its size is not valid',
        INVALID_COMPONENTS: 'its ingredients are not valid',
        KIND_CHANGED: 'it is both a regular and a special pizza',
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
          constructive: 'Mesas mais curtas primeiro',
          'insertion-local-search': 'Inserção com pesquisa local',
          'best-of-both': 'Melhor das duas heurísticas',
        },
        algorithmHints: {
          baseline: 'Rápido: pizzas pela ordem em que foram aceites.',
          exhaustive:
            'Experimenta todas as ordens dentro do limite de tempo. Só é útil para poucas pizzas.',
          constructive:
            'Muito rápido: as mesas com menos trabalho por fazer vão primeiro. Pode ser pior do que a ordem de chegada.',
          'insertion-local-search':
            'Melhora a ordem de chegada passo a passo e para no primeiro limite que atingir. Nunca é pior do que a ordem de chegada.',
          'best-of-both':
            'Corre as duas heurísticas anteriores, fica com o melhor plano e indica qual ganhou. Os limites são os da inserção.',
        },
        parameters: {
          timeLimitSeconds: 'Limite de tempo (segundos)',
          maxEvaluations: 'Limite de avaliações',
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
          size_without_preparation_rule:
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
          unavailable_during:
            '{{resourceId}} está indisponível durante parte do plano e só foi usado fora desse período.',
          activity_overrun:
            'Pizza {{pizzaId}}: {{activity}} com {{overrunSeconds}} s de atraso, por isso o plano assume que termina na origem do plano.',
          fixed_on_unavailable_resource:
            'A pizza {{pizzaId}} está a ser preparada em {{resourceId}}, que agora está indisponível. Esse trabalho foi mantido.',
          exhaustive_timed_out:
            'A pesquisa atingiu o limite de tempo: esta é a melhor das {{evaluated}} ordens que experimentou.',
          search_budget_exhausted:
            'A pesquisa gastou todo o budget: este é o melhor plano encontrado em {{evaluated}} avaliações.',
        },
        compare: {
          title: 'Comparar métodos',
          intro:
            'Calcula um plano por método com as mesmas encomendas e a mesma cozinha. Nada é guardado: para usar um plano, gere-o acima com o método escolhido.',
          methods: 'Métodos a comparar',
          parameters: {
            timeLimitSeconds: 'Segundos para cada pesquisa',
            maxEvaluations: 'Avaliações para cada inserção',
          },
          run: 'Comparar planos',
          running: 'A calcular os planos...',
          summary: 'Resultado de cada método',
          best: 'Melhor plano: {{methods}}.',
          bestTag: 'Melhor',
          noBest: 'Nenhum método tem um plano viável.',
          notes: 'Avisos de cada plano',
          gantt: 'Planos lado a lado',
          ganttHint:
            'Cada funcionário e cada lugar do forno tem uma linha por método, na mesma escala. Os tempos são minutos e segundos desde a origem dos planos ({{origin}}).',
          employee: 'Funcionário {{id}}',
          highlight: 'Destacar',
          noHighlight: 'Nenhuma mesa',
          started: 'Já começou',
          chosen: 'Mesa destacada',
          times: 'Tempos de todas as pizzas',
        },
        details: {
          specialPizza: 'Pizza especial',
          origin: 'Origem do plano (0 s)',
          search: '{{evaluated}} de {{total}} ordens experimentadas',
          evaluated: 'Avaliações: {{evaluated}}',
          localOptimum: 'Nenhuma alteração isolada melhora esta ordem.',
          winner:
            'Escolhida: {{method}} (espera {{waiting}}, intervalo {{gap}})',
          notChosen:
            'Não escolhida: {{method}} (espera {{waiting}}, intervalo {{gap}})',
          tie: 'As duas heurísticas têm os mesmos totais.',
          protectionFallback:
            'A ordem encontrada atrasaria uma encomenda aceite, por isso manteve-se a ordem do plano anterior.',
          runtime: 'Tempo de cálculo',
          objective: 'Objetivo, por prioridade',
          totalWaitingSeconds: 'Espera total das mesas',
          totalReadinessGapSeconds:
            'Intervalo total entre a primeira e a última pizza',
          planFinishSeconds: 'Última pizza pronta',
          objectiveHint:
            'O segundo valor só desempata planos com a mesma espera total.',
          noDiagnostics: 'Não foram indicados avisos nem problemas.',
          blockedTitle: 'O plano não é viável:',
          blocked: {
            no_employee_available:
              'não há nenhum funcionário disponível para a montar.',
            no_oven_available:
              'não há nenhum forno disponível para a cozinhar.',
          },
          tables: 'Mesas',
          tablesHint:
            'A espera vai da submissão da encomenda até à sua última pizza pronta. O intervalo vai da primeira à última pizza pronta.',
          firstReady: 'Primeira pizza pronta',
          lastReady: 'Última pizza pronta',
          waiting: 'Espera',
          gap: 'Intervalo',
          completed_one: '{{count}} pizza já pronta',
          completed_other: '{{count}} pizzas já prontas',
          deadline: 'Aceite até',
          afterHorizon: 'Depois do horizonte',
          activities_one: 'Atividades ({{count}} pizza)',
          activities_other: 'Atividades ({{count}} pizzas)',
          activitiesHint:
            'Por ordem de saída. Os desvios contam a partir da origem do plano; tempos sobrepostos são trabalho em paralelo.',
          pizza: 'Mesa / pizza',
          release: 'Disponível',
          assembly: 'Montagem',
          cooking: 'Cozedura',
          duration: 'Duração',
          slot: '{{oven}}, lugar {{slot}}',
          state: 'Estado',
          states: {
            planned: 'Planeada',
            in_progress: 'Em curso',
            completed: 'Pronta',
          },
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
    viewerPlan: {
      select: 'Plano de preparação',
      none: 'Sem plano',
      restart: 'Reproduzir do início',
      open: 'Ver este plano na cozinha 3D',
      details: 'Detalhes e métricas do plano',
      clock: 'Hora no plano: {{time}}',
      special: {
        title: 'Pizza especial (simulação)',
        hint: 'Simula mais uma pizza na cozinha. Não cria nenhuma encomenda, não guarda nenhum plano e não gasta stock.',
        choose: 'Escolher...',
        submit: 'Simular pizza especial',
        running: 'A calcular...',
        active: 'Simulação:',
        placement:
          'a pizza especial é a número {{position}} de {{total}} a ser preparada e coze {{seconds}} s em {{oven}}, lugar {{slot}}.',
        notPlaced: 'não foi possível colocar a pizza especial neste plano.',
        leave: 'Sair da simulação',
        short: 'Especial',
        overlay: {
          open: 'Pizza especial',
          title: 'Pizza especial',
          startFrom: 'Partir de uma pizza do menu',
          useRecipe: 'Usar receita',
          limits: {
            one: 'escolher uma',
            upToOne: 'no máximo um',
            any: 'quantos quiser',
          },
          summary: 'Seleção:',
          nothing: 'ainda nada escolhido',
          noSize: 'sem tamanho',
          clear: 'Limpar seleção',
          order: 'Pedido especial!',
          orderHint: 'Escolhe primeiro um tamanho e pelo menos uma massa.',
          ordered: 'Pedido da pizza especial criado (simulação).',
          orderedHint:
            'Não é uma encomenda de cliente e ainda não foi enviado.',
          bom: 'Receita válida. Unidades de massa: {{units}}. Ingredientes: {{entries}}.',
          toFix: 'Antes de poder ser pedida:',
          removedIngredient: 'Ingrediente {{id}}',
          timingFailed:
            'Não foi possível ler os tempos de preparação da cozinha.',
          refused:
            'Não é possível usar a receita de {{name}}. A seleção não mudou:',
          problems: {
            SIZE_REQUIRED: 'Escolha um tamanho',
            SIZE_UNAVAILABLE: 'O tamanho escolhido já não está disponível',
            TOO_FEW: 'Falta: {{type}}',
            TOO_MANY: '{{type}}: no máximo {{max}}, e não {{names}}',
            DUPLICATE_INGREDIENT: '{{name}}: está repetido',
            UNAVAILABLE: '{{name}}: não está disponível',
            NO_PREPARATION_ROLE:
              '{{name}}: a cozinha não tem tempos de preparação para este tipo',
            NO_SIZE: '{{name}}: não está configurado para nenhum tamanho',
            SIZE_NOT_CONFIGURED:
              '{{name}}: não está configurado para o tamanho {{size}}',
            DOUGH_UNITS_MISSING:
              '{{name}}: não tem unidades de massa definidas para o tamanho {{size}}',
            TIMING_NOT_READ:
              'Os tempos de preparação da cozinha ainda não foram lidos',
            NO_ACTIVE_KITCHEN: 'Não há nenhuma configuração de cozinha ativa',
            TIMING_RULE_MISSING:
              'A cozinha ativa não tem tempos de preparação para o tamanho {{size}}',
            TIMING_PARAMETER_MISSING:
              'O tamanho {{size}} não tem um tempo de preparação válido: {{parameter}}',
          },
          parameters: {
            doughBaseSeconds: 'montagem da massa, tempo base',
            doughPerUnitSeconds:
              'montagem da massa, tempo por unidade de massa',
            sauceBaseSeconds: 'montagem do molho, tempo base',
            saucePerDoughUnitSeconds:
              'montagem do molho, tempo por unidade de massa',
            perToppingOrCheeseEntrySeconds:
              'montagem, tempo por topping ou queijo',
            baseDurationSeconds: 'cozedura, tempo base',
            perDoughUnitSeconds: 'cozedura, tempo por unidade de massa extra',
            perToppingEntrySeconds: 'cozedura, tempo por topping',
          },
        },
        options: {
          empty:
            'Não há com que fazer uma pizza especial: é preciso pelo menos uma massa ativa e uma pizza com um tamanho.',
          failed: 'Não foi possível carregar os tamanhos e os ingredientes.',
          outdated:
            'Não foi possível atualizar os tamanhos e os ingredientes, que podem ter mudado.',
        },
        errors: {
          notPlannable: 'Esta pizza tem componentes sem tempos de preparação',
          sizeWithoutRule:
            'A cozinha não tem tempos de preparação para este tamanho.',
          invalidData:
            'Os dados do planeamento estão incompletos ou são inválidos, por isso não foi possível simular a pizza.',
          noKitchen:
            'Não há nenhuma configuração de cozinha ativa. Ative uma primeiro.',
          unavailable:
            'O serviço de planeamento não respondeu. Nada foi criado: pode tentar de novo.',
          invalidInput: 'Esta pizza não está disponível neste tamanho.',
          forbidden: 'Não tem permissão para simular pizzas.',
          unauthenticated: 'A sua sessão terminou. Inicie sessão novamente.',
          unknown: 'Não foi possível simular a pizza.',
        },
      },
      simulation: 'Simulação',
      preview:
        'Reprodução do plano calculado pela IA. Não inicia nem regista nenhuma preparação.',
      outdated: 'Este plano não descreve a cozinha tal como está agora:',
      notFound: 'Este plano não existe.',
      refreshFailed:
        'Não foi possível verificar se este plano continua atualizado. Pode ter mudado. Nova tentativa dentro de momentos.',
      lastChecked: 'Última verificação: {{time}}.',
      sceneOutdated:
        'A cozinha ativa mudou depois de ser carregada aqui: esta não é a atual.',
      loadCurrent: 'Carregar a cozinha atual',
      kitchenUnavailable:
        'Não foi possível carregar a configuração de cozinha deste plano, por isso não pode ser reproduzido.',
      kitchenGone:
        'A configuração de cozinha deste plano já não existe, por isso não pode ser reproduzido.',
      versionUnavailable: {
        unknown:
          'Este plano não indica com que versão de "{{name}}" foi calculado, por isso não é mostrado.',
        resources:
          'Este plano foi calculado com a versão {{version}} dos recursos de "{{name}}", que não está disponível. Não é mostrado com outros recursos.',
        layout:
          'Este plano foi calculado com a versão {{version}} do layout de "{{name}}", que não está disponível. Não é mostrado noutro layout.',
        line: 'Este plano foi calculado com a versão {{version}} da linha de montagem de "{{name}}", que não está disponível. Não é mostrado com outra.',
      },
      replan: {
        action: 'Gerar um novo plano',
        askManager: 'Peça a um gestor para gerar e ativar um novo plano.',
      },
      moreProblems_one: '(e mais {{count}} problema)',
      moreProblems_other: '(e mais {{count}} problemas)',
      notes: {
        superseded: 'Foi substituído por outro plano.',
        expired: 'O prazo para o confirmar terminou.',
        kitchenNotActive: 'A sua configuração de cozinha já não é a ativa.',
        resourcesChanged:
          'Os recursos da cozinha mudaram. O plano é mostrado com os recursos com que foi calculado.',
        layoutChanged:
          'O layout da cozinha ou a sua linha de montagem mudou. O plano é mostrado no layout com que foi calculado.',
        layoutUnknown:
          'Este plano não indica com que layout foi calculado, por isso é mostrado no atual.',
        rulesChanged: 'As regras de tempos de preparação mudaram.',
        availabilityChanged:
          'A disponibilidade de funcionários ou fornos mudou.',
      },
      problems: {
        NOT_A_PLAN: 'O plano não tem atividades.',
        UNSUPPORTED_VERSION: 'O visualizador não suporta esta versão do plano.',
        NOT_OK_STATUS: 'O cálculo do plano não terminou corretamente.',
        UNSUPPORTED_TIME_UNIT:
          'O plano usa uma unidade de tempo não suportada.',
        INVALID_PLAN_ORIGIN: 'O plano não tem uma hora de início válida.',
        INFEASIBLE: 'O plano não é viável, por isso não pode ser reproduzido.',
        VERSION_MISMATCH:
          'Os recursos da cozinha mudaram desde que este plano foi calculado. Gere um plano novo.',
        INVALID_ACTIVITY: 'O plano tem uma atividade incompleta.',
        DUPLICATE_PIZZA: 'A pizza {{pizzaId}} está planeada duas vezes.',
        UNKNOWN_PIZZA: 'Faltam os dados da pizza {{pizzaId}}.',
        REJECTED_PIZZA:
          'A pizza {{pizzaId}} não pode ser mostrada: $t(viewerPlan.rejectReasons.{{reason}}).',
        DISPATCH_MISMATCH:
          'A sequência do plano não corresponde às suas pizzas.',
        INVALID_INTERVAL: 'A pizza {{pizzaId}} tem tempos inválidos.',
        BEFORE_RELEASE:
          'A pizza {{pizzaId}} começa antes de a encomenda ser aceite.',
        COOKING_BEFORE_ASSEMBLY:
          'A pizza {{pizzaId}} vai ao forno antes de estar montada.',
        UNKNOWN_RESOURCE:
          'O plano usa um recurso que esta cozinha não tem ({{resourceId}}).',
        WRONG_RESOURCE_TYPE:
          'O plano usa {{resourceId}} para o tipo de trabalho errado.',
        INVALID_SLOT:
          'A pizza {{pizzaId}} usa um lugar que {{resourceId}} não tem.',
        RESOURCE_CONFLICT:
          '{{resourceId}} é usado por duas pizzas ao mesmo tempo.',
        UNMAPPED_RESOURCE: '{{resourceId}} não tem um objeto na cozinha 3D.',
        MISSING_LINE_PART:
          'Esta cozinha não tem uma linha de montagem completa (dispensador, plataforma e passadeira).',
        NO_ROBOTIC_ARM: 'A linha de montagem não tem nenhum braço robótico.',
      },
      rejectReasons: {
        INVALID_ID: 'não tem um id válido',
        INVALID_GROUP: 'o grupo da encomenda não é válido',
        INVALID_SIZE: 'o tamanho não é válido',
        INVALID_COMPONENTS: 'os ingredientes não são válidos',
        KIND_CHANGED: 'é ao mesmo tempo uma pizza normal e especial',
      },
    },
    kitchenConfig: {
      planWithActive: 'Planear com a cozinha ativa',
    },
  },
};
