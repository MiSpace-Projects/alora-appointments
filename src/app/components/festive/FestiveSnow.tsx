import styles from './snow.module.css';

const FLAKES = Array.from({ length: 22 }, (_, index) => index);

export function FestiveSnow() {
  return (
    <div className={styles.snow} aria-hidden="true">
      {FLAKES.map((index) => (
        <span key={index} className={styles.flake} />
      ))}
    </div>
  );
}
