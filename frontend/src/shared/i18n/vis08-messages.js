/** Texts of the animated kitchen playback controls (VIS08). */
export const vis08Messages = {
  en: {
    kitchenConfig: {
      viewer: {
        crashed: 'The 3D viewer stopped because of an error.',
        retry: 'Reload the viewer',
        playback: {
          title: 'Assembly-line playback',
          noPlan: 'No plan loaded',
          standalone: 'Standalone simulation · FIFO, 5 s baking',
          aiPlan: 'AI plan · {{id}}',
          startStandalone: 'Start simulation',
          addPizza: '+ Simulated pizza',
          pause: 'Pause',
          resume: 'Resume',
          speed: 'Speed',
          timeline: 'Timeline',
          timelineEmpty: 'No planned activities to show.',
          waitingOven_one: '{{count}} assembled pizza waiting for an oven',
          waitingOven_other: '{{count}} assembled pizzas waiting for an oven',
          status: {
            idle: 'Idle',
            running: 'Running',
            paused: 'Paused',
            unavailable: 'Unavailable',
            blocked: 'Blocked',
            finished: 'Finished',
          },
        },
      },
    },
  },
  pt: {
    kitchenConfig: {
      viewer: {
        crashed: 'O visualizador 3D parou devido a um erro.',
        retry: 'Recarregar o visualizador',
        playback: {
          title: 'Reprodução da linha de montagem',
          noPlan: 'Nenhum plano carregado',
          standalone: 'Simulação standalone · FIFO, 5 s de forno',
          aiPlan: 'Plano AI · {{id}}',
          startStandalone: 'Iniciar simulação',
          addPizza: '+ Pizza simulada',
          pause: 'Pausar',
          resume: 'Retomar',
          speed: 'Velocidade',
          timeline: 'Linha temporal',
          timelineEmpty: 'Sem atividades planeadas para mostrar.',
          waitingOven_one: '{{count}} pizza já montada à espera de forno',
          waitingOven_other: '{{count}} pizzas já montadas à espera de forno',
          status: {
            idle: 'Parado',
            running: 'A decorrer',
            paused: 'Em pausa',
            unavailable: 'Indisponível',
            blocked: 'Bloqueado',
            finished: 'Terminado',
          },
        },
      },
    },
  },
};
