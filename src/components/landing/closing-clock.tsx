"use client";

import { useInView } from "motion/react";
import Image from "next/image";
import { useRef } from "react";
import styles from "./closing-clock.module.css";

function ClockDial({ before, after }: { before: string; after: string }) {
  return (
    <span className={styles.dial}>
      <span className={styles.digit}>{after}</span>
      <span className={`${styles.half} ${styles.top} ${styles.previousTop}`}>
        <span className={styles.digit}>{before}</span>
      </span>
      <span className={`${styles.half} ${styles.bottom} ${styles.previousBottom}`}>
        <span className={styles.digit}>{before}</span>
      </span>
      <span className={`${styles.half} ${styles.bottom} ${styles.nextBottom}`}>
        <span className={styles.digit}>{after}</span>
      </span>
    </span>
  );
}

/** Перекидные цифры продолжают изображение часов в той же перспективе. */
export function ClosingClock() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { amount: 0.35 });

  return (
    <div ref={ref} aria-hidden="true" data-animating={inView || undefined} className={styles.clock}>
      <div className={styles.body}>
        <Image
          src="/landing/clock.webp"
          alt=""
          width={960}
          height={960}
          sizes="(min-width: 40rem) 352px, min(100vw, 352px)"
          className={styles.image}
          draggable={false}
        />
        <div className={styles.display}>
          <ClockDial before="18" after="19" />
          <ClockDial before="59" after="00" />
        </div>
      </div>
    </div>
  );
}
