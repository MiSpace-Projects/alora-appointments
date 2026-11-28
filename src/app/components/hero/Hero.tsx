'use client';

import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { motion } from 'framer-motion';
import ProtectedLink from '../protected/ProtectedLink';
import styles from './Hero.module.css';
import { HeroPortrait } from './HeroPortrait';
import { heroVariants, textBlockVariants, visualVariants } from './heroAnimations';
import { heroActions, heroCopy } from './heroData';
import { FestiveDecor } from '../festive/FestiveDecor';
import { FestiveHat } from '../festive/FestiveHat';

export default function Hero({ festive = false }: { festive?: boolean }) {
  return (
    <motion.section
      className={styles.hero}
      initial="hidden"
      animate="visible"
      variants={heroVariants}
    >
      {festive && <FestiveDecor />}
      <motion.div className={styles.content} variants={textBlockVariants}>
        <p className={styles.label}>{festive ? heroCopy.festiveLabel : heroCopy.label}</p>
        <h1 className={`${styles.title}${festive ? ` ${styles.titleFestive}` : ''}`}>
          {festive ? (
            <>
              <span className={styles.titleLetter}>
                {heroCopy.title.charAt(0)}
                <FestiveHat className={styles.wordmarkHat} />
              </span>
              {heroCopy.title.slice(1)}
            </>
          ) : (
            heroCopy.title
          )}
        </h1>
        <p className={styles.description}>{heroCopy.description}</p>

        <div className={styles.actions}>
          {heroActions.map((action) => {
            const className = styles[action.variant];
            const content = (
              <>
                {action.label}
                <ArrowUpRight aria-hidden="true" size={17} strokeWidth={1.7} />
              </>
            );

            return action.protected ? (
              <ProtectedLink key={action.href} href={action.href} className={className}>
                {content}
              </ProtectedLink>
            ) : (
              <Link key={action.href} href={action.href} className={className}>
                {content}
              </Link>
            );
          })}
        </div>
      </motion.div>

      <motion.div className={styles.portrait} variants={visualVariants}>
        <HeroPortrait
          desktopSrc="/hero/alora-afro-cutout-v2.webp"
          mobileSrc="/hero/alora-afro-mobile-light-cutout.webp"
          alt="Monochrome side-profile portrait of a woman with natural hair"
          themeClassName={styles.lightPortrait}
          priority
        />
        <HeroPortrait
          desktopSrc="/hero/alora-dark-desktop-cutout.webp"
          mobileSrc="/hero/alora-dark-mobile-cutout.webp"
          alt="Portrait of a woman with a natural afro, hand resting at her temple"
          themeClassName={styles.darkPortrait}
          priority
        />
      </motion.div>
    </motion.section>
  );
}
