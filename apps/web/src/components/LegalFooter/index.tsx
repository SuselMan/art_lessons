import { useLocale, useT } from '../../i18n'
import styles from './LegalFooter.module.css'

export function LegalFooter() {
  const locale = useLocale()
  const t = useT()

  return (
    <footer className={styles.footer}>
      <nav className={styles.links} aria-label={t('legal.navigation')}>
        <a href={`/legal/privacy.html?lang=${locale}`}>{t('legal.privacy')}</a>
        <a href={`/legal/terms.html?lang=${locale}`}>{t('legal.terms')}</a>
      </nav>
    </footer>
  )
}
