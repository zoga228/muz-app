import type { ComponentType, ReactNode } from "react";
import { cx } from "./primitives";

/**
 * Корпус телефона для макетов на лендинге. Внутри — экран кабинета или переписки.
 * Сам корпус декоративный; что показывать читалкам экрана, решает тот, кто его использует.
 */
export function Phone({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className={cx("relative mx-auto w-full max-w-[19rem]", className)}>
      {/* Мягкий свет под телефоном — как на студийной съёмке. */}
      <div
        aria-hidden
        className="absolute inset-x-[-30%] top-[12%] bottom-[-6%] -z-10 rounded-full bg-radial from-primary/22 to-transparent to-70% blur-2xl"
      />
      <div className="rounded-[2.9rem] bg-inverse p-[7px] shadow-float ring-1 ring-inverse-foreground/10">
        <div className="relative h-[38rem] overflow-hidden rounded-[2.45rem] bg-background">
          <div aria-hidden className="absolute top-2.5 left-1/2 z-20 h-6 w-24 -translate-x-1/2 rounded-full bg-inverse" />
          {children}
        </div>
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
      <span className="inline-flex size-8 items-center justify-center rounded-[0.6rem] bg-primary text-primary-foreground">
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
