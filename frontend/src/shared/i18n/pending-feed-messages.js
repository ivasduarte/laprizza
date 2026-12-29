/** Texts of the pending-order feed in the 3D page (WEB10). */
export const pendingFeedMessages = {
  en: {
    orders: {
      feed: {
        title: 'Pizzas waiting to start',
        hint: 'By arrival. The plan decides when each one is prepared: a new pizza only appears in the 3D kitchen when a plan includes it.',
        connection: 'Pizza queue',
        status: {
          connecting: 'Connecting',
          live: 'Live',
          reconnecting: 'Reconnecting',
          stale: 'Stale',
          offline: 'Offline',
        },
        lastSync: 'Last synchronized: {{time}}',
        neverSynced: 'Not synchronized yet',
        cached:
          'This is what was read at {{time}}, not the current state: it may have changed.',
        offline:
          'There is no network connection. The pizza queue is read when it is back.',
        resync: 'Resync',
        resyncing: 'Resyncing…',
        truncated:
          'The queue is too long to be read at once: the last pizzas may be missing or out of date.',
        empty: 'No pizza is waiting to start.',
        forbidden: 'You do not have permission to see the pizza queue.',
        sessionExpired:
          'Your session has ended. Log in again to see the pizza queue.',
      },
    },
  },
  pt: {
    orders: {
      feed: {
        title: 'Pizzas à espera de início',
        hint: 'Por ordem de chegada. O plano decide quando cada uma é preparada: uma pizza nova só aparece na cozinha 3D quando um plano a inclui.',
        connection: 'Fila de pizzas',
        status: {
          connecting: 'A ligar',
          live: 'Atualizada',
          reconnecting: 'A religar',
          stale: 'Desatualizada',
          offline: 'Sem rede',
        },
        lastSync: 'Última sincronização: {{time}}',
        neverSynced: 'Ainda não sincronizada',
        cached:
          'Isto foi lido em {{time}} e não é o estado atual: pode ter mudado.',
        offline:
          'Não há ligação à rede. A fila de pizzas é lida quando a ligação voltar.',
        resync: 'Sincronizar',
        resyncing: 'A sincronizar…',
        truncated:
          'A fila é demasiado longa para ser lida de uma vez: as últimas pizzas podem faltar ou estar desatualizadas.',
        empty: 'Nenhuma pizza está à espera de início.',
        forbidden: 'Não tem permissão para ver a fila de pizzas.',
        sessionExpired:
          'A sua sessão terminou. Inicie sessão novamente para ver a fila de pizzas.',
      },
    },
  },
};
