import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useGetCustomersMe } from '../../api/generated/default/default';
import QueryState from '../../shared/ui/entity/query-state.jsx';
import { CustomerContacts } from './customers-detail.jsx';
import CustomerForm from './customers-form.jsx';
import { useCan } from '../../shared/auth/use-can.js';
import '../../shared/ui/entity/entity.css';

export default function MyCustomerPage() {
  const { t } = useTranslation();
  const hasData = (query) => query.state.data !== undefined;
  const me = useGetCustomersMe({
    query: { refetchOnWindowFocus: hasData, refetchOnReconnect: hasData },
  });
  // customers:write:own: create the own record once, then change its phone and address.
  const canWrite = useCan('customers:write:own');
  const [editing, setEditing] = useState(false);
  // A Customer account without a customer record creates its own (once).
  const noProfile =
    me.isError &&
    me.error?.status === 404 &&
    me.error?.code === 'CUSTOMER_PROFILE_NOT_FOUND';

  const renderRecord = () => {
    if (editing && canWrite) {
      return (
        <CustomerForm
          self
          customer={me.data}
          onSaved={() => setEditing(false)}
          onCancel={() => setEditing(false)}
        />
      );
    }
    return (
      <section className="entity-card" aria-labelledby="my-data-title">
        <h2 id="my-data-title">{t('myData.contactsTitle')}</h2>
        <CustomerContacts customer={me.data} />
        <div className="entity-note">
          {!canWrite && <p className="entity-hint">{t('myData.readOnly')}</p>}
          <div className="entity-actions">
            {canWrite && (
              <button type="button" onClick={() => setEditing(true)}>
                {t('myData.edit')}
              </button>
            )}
            <Link className="button secondary small" to="/change-password">
              {t('nav.changePassword')}
            </Link>
          </div>
        </div>
      </section>
    );
  };

  return (
    <div className="entity-page">
      <header className="entity-header">
        <h1>{t('myData.title')}</h1>
      </header>

      {noProfile && canWrite ? (
        <CustomerForm self onSaved={() => me.refetch()} />
      ) : (
        <QueryState query={me} unavailableText={t('myData.noProfile')}>
          {me.data && renderRecord()}
        </QueryState>
      )}
    </div>
  );
}
