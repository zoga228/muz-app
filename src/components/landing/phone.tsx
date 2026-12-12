import Image from "next/image";
import type { ComponentType, ReactNode } from "react";
import { cx } from "./primitives";
import styles from "./showcase.module.css";

/**
 * Корпус телефона для макетов на лендинге. Внутри — экран кабинета или переписки.
 * Сам корпус декоративный; что показывать читалкам экрана, решает тот, кто его использует.
 */
export function Phone({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className={cx(`${styles.phone} relative isolate mx-auto aspect-[516/1010] w-full max-w-[19rem]`, className)}>
      <Image
        src="/landing/phone-frame.webp"
        alt=""
        width={516}
        height={1010}
        unoptimized
        className="pointer-events-none absolute inset-0 -z-10 size-full"
      />
      <div className={`${styles.phoneScreen} absolute overflow-hidden bg-background`}>
        <div aria-hidden className="absolute top-2.5 left-1/2 z-20 h-5 w-20 -translate-x-1/2 rounded-full bg-hero" />
        {children}
      </div>
    </div>
  );
}

/** Шапка экрана в телефоне: под «островком», с иконкой и подписью. */
export function PhoneHeader({
  icon: Icon,
  title,
  aside,
}: {
  icon: ComponentType<{ className?: string }>;
  title: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <div className="flex items-center gap-2.5 border-b border-border bg-card px-4 pt-12 pb-3">
      <span className="inline-flex size-8 items-center justify-center rounded-full bg-accent text-accent-foreground">
        <Icon className="size-4" />
      </span>
      <span className="min-w-0 flex-1 truncate text-sm font-semibold text-foreground">{title}</span>
      {aside}
    </div>
  );
}

/** Три точки «печатает…». */
export function TypingDots({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cx("inline-flex items-center gap-1", className)}>
      {[0, 160, 320].map((delay) => (
        <span
          key={delay}
          className="size-1.5 animate-typing rounded-full bg-current"
          style={{ animationDelay: `${delay}ms` }}
        />
      ))}
    </span>
  );
}
