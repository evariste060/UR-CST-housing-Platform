import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  NOTIFICATION_CATEGORY_LABELS,
  type NotificationPreferenceItem,
  type NotificationPreferences as Preferences,
} from '@urcst/shared';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/useAuth';
import { ApiError, api } from '../lib/api';
import { t, tNode } from '../i18n';
import { Skeleton } from './StateBlocks';
import { useToast } from './Toast';

const KEY = ['notification-preferences'];

/** Turn each kind of notification on or off, in the app and by email. */
export function NotificationPreferences() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { user } = useAuth();
  const { data, isError } = useQuery({ queryKey: KEY, queryFn: api.notificationPreferences });

  async function save(
    item: NotificationPreferenceItem,
    change: Partial<NotificationPreferenceItem>,
    undo = true,
  ) {
    const next = { ...item, ...change };
    try {
      queryClient.setQueryData<Preferences>(KEY, await api.saveNotificationPreference(next));
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
      toast(t('Saved: {name}.', { name: t(NOTIFICATION_CATEGORY_LABELS[item.category]) }), {
        undo: undo ? () => void save(next, item, false) : undefined,
      });
    } catch (error) {
      toast(error instanceof ApiError ? error.message : 'Please try again.', { type: 'error' });
    }
  }

  const accountPage =
    user?.role === 'LANDLORD' ? '/landlord/account' : user?.role === 'STUDENT' ? '/account' : null;

  return (
    <section className="panel mt-6" aria-labelledby="prefs-h">
      <h2 className="t-card" id="prefs-h">
        {t('Choose what you get')}
      </h2>
      <p className="t-support">
        {t(
          'Turn a kind of notification off in the app, by email, or both. Important account messages, such as password resets, are always sent.',
        )}
      </p>
      {isError ? (
        <p className="err-msg">
          {t('Your choices could not be loaded. Refresh the page to try again.')}
        </p>
      ) : !data ? (
        <Skeleton height={160} />
      ) : (
        <>
          {!data.emailNotifications && (
            <p className="notice warn">
              {t(
                'Email notifications are off for your whole account, so none of these are emailed.',
              )}{' '}
              {accountPage && <Link to={accountPage}>{t('Turn them on in your account.')}</Link>}
            </p>
          )}
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <caption className="sr-only">{t('Notification choices')}</caption>
              <thead>
                <tr className="border-b border-line">
                  <th scope="col" className="p-2 text-sm font-semibold text-muted">
                    {t('Kind')}
                  </th>
                  <th scope="col" className="p-2 text-sm font-semibold text-muted">
                    {t('In the app')}
                  </th>
                  <th scope="col" className="p-2 text-sm font-semibold text-muted">
                    {t('By email')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((item) => {
                  const name = t(NOTIFICATION_CATEGORY_LABELS[item.category]);
                  return (
                    <tr key={item.category} className="border-b border-line last:border-b-0">
                      <th scope="row" className="p-2 font-semibold">
                        {tNode(name)}
                      </th>
                      <td className="p-2">
                        <label className="inline-flex min-h-11 items-center gap-2">
                          <input
                            type="checkbox"
                            role="switch"
                            className="size-5"
                            checked={item.inApp}
                            aria-label={t('{name} in the app', { name })}
                            onChange={(event) => void save(item, { inApp: event.target.checked })}
                          />
                          {item.inApp ? t('On') : t('Off')}
                        </label>
                      </td>
                      <td className="p-2">
                        <label className="inline-flex min-h-11 items-center gap-2">
                          <input
                            type="checkbox"
                            role="switch"
                            className="size-5"
                            checked={item.email}
                            disabled={!data.emailNotifications}
                            aria-label={t('{name} by email', { name })}
                            onChange={(event) => void save(item, { email: event.target.checked })}
                          />
                          {item.email && data.emailNotifications ? t('On') : t('Off')}
                        </label>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
