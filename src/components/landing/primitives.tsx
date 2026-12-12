import type { ComponentProps, ComponentType, ReactNode } from "react";
import Link from "next/link";
import styles from "./shiny-button.module.css";

/**
 * Склейка классов без «умного» слияния. Общий `cn` считает типографические утилиты
 * (`text-h1`, `text-small`…) цветом и выбрасывает их рядом с `text-foreground`, поэтому на лендинге
 * классы просто соединяются, а конфликтующих пар мы не пишем.
 */
export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

type IconType = ComponentType<{ className?: string; "aria-hidden"?: boolean }>;

/** Контейнер лендинга: 1200 px (DESIGN.md, раздел 5). */
export function Container({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cx("mx-auto w-full max-w-[1200px] px-4 sm:px-6", className)}>{children}</div>;
}

/** Вертикальные отступы основных и связанных секций лендинга. */
const SECTION_SPACING = {
  default: "py-16 md:py-20 lg:py-24",
  /** Секция продолжает предыдущую: без верхнего отступа. */
  flushTop: "pb-14 md:pb-18 lg:pb-22",
  /** За секцией сразу идёт связанный блок: нижний отступ меньше. */
  tightBottom: "pt-16 pb-6 md:pt-20 md:pb-8 lg:pt-24",
} as const;

/** Секция с якорем. `scroll-mt` не даёт прилипающей шапке перекрыть заголовок при переходе по якорю. */
export function Section({
  id,
  labelledBy,
  spacing = "default",
  className,
  children,
}: {
  id?: string;
  labelledBy?: string;
  spacing?: keyof typeof SECTION_SPACING;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={labelledBy} className={cx("scroll-mt-20", SECTION_SPACING[spacing], className)}>
      <Container>{children}</Container>
    </section>
  );
}

/** Метка над заголовком: значок и подпись на общей подложке. */
export function Eyebrow({
  icon: Icon,
  tone = "default",
  children,
}: {
  icon?: IconType;
  tone?: "default" | "onHero";
  children: ReactNode;
}) {
  return (
    <p
      className={cx(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-small font-medium",
        tone === "onHero" ? "bg-hero-foreground/10 text-hero-foreground ring-1 ring-inset ring-hero-foreground/20" : "bg-muted text-foreground",
      )}
    >
      {Icon ? <Icon aria-hidden className={cx("size-3.5 shrink-0", tone === "onHero" ? "text-landing-action" : "text-accent-foreground")} /> : null}
      {children}
    </p>
  );
}

/** Слово в заголовке секции, выделенное core-цветом. Используется как тег `<mark>` в текстах. */
export function markAccent(chunks: ReactNode) {
  return <span className="text-primary">{chunks}</span>;
}

/** Шапка секции по центру: чип и заголовок. */
export function CenteredHeading({
  id,
  eyebrow,
  eyebrowIcon,
  title,
  lead,
}: {
  id: string;
  eyebrow?: ReactNode;
  eyebrowIcon?: IconType;
  title: ReactNode;
  lead?: ReactNode;
}) {
  return (
    <div className="reveal mx-auto flex max-w-3xl flex-col items-center gap-4 text-center md:gap-5">
      {eyebrow ? <Eyebrow icon={eyebrowIcon}>{eyebrow}</Eyebrow> : null}
      <h2 id={id} className="text-h1 tracking-[-0.038em] text-balance text-foreground">
        {title}
      </h2>
      {lead ? <p className="max-w-[40rem] text-lead text-pretty text-muted-foreground">{lead}</p> : null}
    </div>
  );
}

/** Асимметричная шапка секции: заголовок (и действие) слева, абзац-лид справа. */
export function SplitHeading({
  id,
  eyebrow,
  eyebrowIcon,
  title,
  lead,
  action,
  tone = "default",
}: {
  id: string;
  eyebrow?: ReactNode;
  eyebrowIcon?: IconType;
  title: ReactNode;
  lead?: ReactNode;
  action?: ReactNode;
  tone?: "default" | "onHero";
}) {
  return (
    <div className="reveal grid gap-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-end lg:gap-12">
      <div className="flex flex-col items-start gap-4">
        {eyebrow ? <Eyebrow icon={eyebrowIcon} tone={tone}>{eyebrow}</Eyebrow> : null}
        <h2 id={id} className={cx("text-h1 tracking-[-0.038em] text-balance", tone === "onHero" ? "text-hero-foreground" : "text-foreground")}>
          {title}
        </h2>
        {action}
      </div>
      {lead ? <p className={cx("max-w-[35rem] text-lead text-pretty", tone === "onHero" ? "text-hero-muted" : "text-muted-foreground")}>{lead}</p> : null}
    </div>
  );
}

const PILL_BASE =
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-full font-medium whitespace-nowrap outline-none transition-[background-color,opacity,transform] duration-150 ease-out select-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background active:translate-y-px motion-reduce:transition-none motion-reduce:active:translate-y-0 [&_svg]:size-4 [&_svg]:shrink-0";

const PILL_VARIANT = {
  primary: "shine bg-primary text-primary-foreground hover:bg-primary/90",
  inverse: "shine bg-inverse text-inverse-foreground hover:bg-inverse/90",
  /** Кнопка формы на первом экране. */
  hero: `${styles.heroButton} focus-visible:ring-hero-foreground focus-visible:ring-offset-hero`,
  outline: "border border-border bg-card text-foreground hover:bg-muted",
  ghost: "text-foreground hover:bg-muted",
} as const;

const PILL_SIZE = {
  sm: "h-9 px-4 text-sm",
  md: "h-11 px-5 text-sm",
  lg: "h-12 px-6 text-base",
  /** Кнопка формы: на телефоне выше (удобнее пальцу), в строке с полем — как обычная. */
  form: "h-12 px-6 text-base sm:h-11 sm:px-5 sm:text-sm",
} as const;

export type PillVariant = keyof typeof PILL_VARIANT;
export type PillSize = keyof typeof PILL_SIZE;

/**
 * Классы кнопки-пилюли лендинга: одни и те же для ссылок и настоящих кнопок.
 * В `className` можно передавать только то, чего нет в базовых классах (ширину, внешние отступы):
 * display, высоту и цвет меняют вариант и размер.
 */
export function pillClass(variant: PillVariant = "primary", size: PillSize = "md", className?: string): string {
  return cx(PILL_BASE, PILL_VARIANT[variant], PILL_SIZE[size], className);
}

/** Ссылка в виде кнопки-пилюли. */
export function PillLink({
  variant,
  size,
  className,
  ...props
}: ComponentProps<typeof Link> & { variant?: PillVariant; size?: PillSize }) {
  return <Link className={pillClass(variant, size, className)} {...props} />;
}

/** Небольшой маркер карточки. */
export function IconDisc({ icon: Icon, tone = "default" }: { icon: IconType; tone?: "default" | "onHero" }) {
  return (
    <span
      className={cx(
        "inline-flex size-9 shrink-0 items-center justify-center rounded-full",
        tone === "default" ? "bg-muted text-accent-foreground" : "bg-hero-foreground/10 text-hero-foreground",
      )}
    >
      <Icon aria-hidden className="size-[1.125rem]" />
    </span>
  );
}

/** Подложка фича-карточки, которая раскрывается при прокрутке. */
export function FeatureCard({ className, children }: { className?: string; children: ReactNode }) {
  return <div data-scroll-card className={cx("flex min-w-0 flex-col gap-5 rounded-hero border border-border bg-card p-5 sm:p-7", className)}>{children}</div>;
}

/** Белая мини-карточка с куском интерфейса внутри фича-карточки. Декоративна: читалкам экрана не показывается. */
export function MiniCard({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div aria-hidden="true" className={cx("min-w-0 rounded-card border border-border/75 bg-background p-3.5 text-card-foreground sm:p-4", className)}>
      {children}
    </div>
  );
}

/** Реплика в макете переписки. Автор различается не только цветом: стороной и подписью. */
export function Bubble({
  from,
  author,
  children,
}: {
  from: "client" | "agent";
  author?: ReactNode;
  children: ReactNode;
}) {
  const isAgent = from === "agent";
  return (
    <div className={cx("flex flex-col gap-1", isAgent ? "items-end" : "items-start")}>
      {author ? <span className="px-1 text-xs font-medium text-muted-foreground">{author}</span> : null}
      <p
        className={cx(
          "max-w-[88%] rounded-2xl px-3.5 py-2 text-body text-pretty",
          isAgent ? "rounded-br-md bg-accent text-accent-foreground" : "rounded-bl-md bg-muted text-foreground",
        )}
      >
        {children}
      </p>
    </div>
  );
}
