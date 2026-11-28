import ProtectedLink from '../protected/ProtectedLink';
import { routes } from '@/app/config/routes';
import styles from './festive.module.css';

export function FestiveRibbon() {
  return (
    <ProtectedLink href={routes.bookNow.path} className={styles.ribbon}>
      <span className={styles.ribbonLong}>
        Festive season at Alora · Book your December look early
      </span>
      <span className={styles.ribbonShort}>Book your festive look early</span>
      <span aria-hidden="true"> →</span>
    </ProtectedLink>
  );
}
