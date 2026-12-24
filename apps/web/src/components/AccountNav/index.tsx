import { useOnlineStatus } from '../../lib/browser/useOnlineStatus'
import { Link, useNavigate } from 'react-router-dom'
import { isLoggedIn, useAuth } from '../../lib/api/authState'
import { logout } from '../../lib/api/api'
import { useLocale, useT } from '../../i18n'
import { Icon } from '../Icon'
import { Avatar } from '../Avatar'
import { Menu } from '../Menu'
import styles from './AccountNav.module.css'

/** Right-hand side of `AppHeader`: the standing navigation links, then the
 *  signed-in person's name as the last thing in the row.
 *
 *  The name is a menu trigger rather than a label — account-scoped actions
 *  (Settings, Log out, and more as they arrive) live under it instead of
 *  competing for room in the header row with the navigation. */
export function AccountNav() {
  const { me, loading, refetch } = useAuth()
  const navigate = useNavigate()
  const t = useT()
  const locale = useLocale()
  const online = useOnlineStatus()
  // Public help is a static document outside the app router.
  const help = !online ? <span className={styles.link} aria-disabled="true">{t('nav.help')}</span> : <a className={styles.link} href={locale === 'ru' ? '/ru/help/' : '/help/'}>{t('nav.help')}</a>

  async function handleLogout() {
    await logout()
    await refetch()
  }

  if (loading && online) return null

  if (!isLoggedIn(me)) {
    return (
      <nav className={styles.nav}>
        {/* One entry point, not two: since #316 there is no separate
            registration — the same address-and-code screen either signs you in
            or makes the account, so a second link would lead to the first. */}
        {online ? <Link className={styles.link} to="/login">{t('nav.logIn')}</Link>
          : <span className={styles.link} aria-disabled="true">{t('nav.logIn')}</span>}
        {/* Settings stays a standing link only while signed out: the menu that
            holds it hangs off the username, and there is no username yet — and
            the language choice is exactly the thing someone may need before
            they can read the sign-up form. */}
        {help}
        <Link className={styles.link} to="/settings">{t('nav.settings')}</Link>
      </nav>
    )
  }

  const displayName = me.name ?? me.email

  return (
    <nav className={styles.nav}>
      {/* No "new project" link here on purpose: creating one is an action of
          the projects list, and it already carries its own button there. */}
      <Link className={styles.link} to="/my-lessons">{t('nav.myLessons')}</Link>
      {help}
      <Menu
        triggerClassName={styles.identity}
        triggerLabel={displayName}
        trigger={
          <>
            <Avatar userId={me.userId} name={displayName} src={me.avatar ?? null} />
            <span className={styles.identityName}>{displayName}</span>
            <Icon name="expand_more" />
          </>
        }
        actions={[
          { label: t('nav.profile'), disabled: !online, onClick: () => navigate('/profile') },
          { label: t('nav.settings'), onClick: () => navigate('/settings') },
          { label: t('nav.logOut'), disabled: !online, onClick: () => { void handleLogout() } },
        ]}
      />
    </nav>
  )
}
