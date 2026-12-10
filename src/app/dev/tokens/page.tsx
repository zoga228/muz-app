import type { Metadata } from "next";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import {
  ArrowRightIcon,
  BotIcon,
  InboxIcon,
  MoreHorizontalIcon,
  PlusIcon,
  SearchIcon,
  SparklesIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Kbd } from "@/components/ui/kbd";
import { Popover, PopoverContent, PopoverDescription, PopoverHeader, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { Progress, ProgressLabel } from "@/components/ui/progress";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Slider } from "@/components/ui/slider";
import { Spinner } from "@/components/ui/spinner";
import { StatusBadge } from "@/components/ui/status-badge";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

// Витрина дизайн-токенов: только для разработки, по ней проверяется DESIGN.md глазами.
// Тексты здесь не переводятся и в messages не выносятся.
// Классы типографики (text-h1, text-small …) склеиваются шаблонной строкой, а не cn(): пока cn не знает
// эти имена, он принимает их за цвет текста и выбрасывает рядом с text-muted-foreground.
export const metadata: Metadata = { title: "Дизайн-токены (разработка)", robots: { index: false, follow: false } };

/** Плашки цветов: [имя токена, класс заливки, класс текста поверх, нужна ли рамка]. */
const SURFACES: [name: string, fill: string, text: string][] = [
  ["background", "bg-background", "text-foreground"],
  ["card", "bg-card", "text-card-foreground"],
  ["popover", "bg-popover", "text-popover-foreground"],
  ["muted", "bg-muted", "text-muted-foreground"],
  ["secondary", "bg-secondary", "text-secondary-foreground"],
  ["accent", "bg-accent", "text-accent-foreground"],
  ["primary", "bg-primary", "text-primary-foreground"],
  ["inverse", "bg-inverse", "text-inverse-foreground"],
  ["success", "bg-success", "text-success-foreground"],
  ["warning", "bg-warning", "text-warning-foreground"],
  ["destructive", "bg-destructive", "text-destructive-foreground"],
  ["sidebar", "bg-sidebar", "text-sidebar-foreground"],
  ["sidebar-accent", "bg-sidebar-accent", "text-sidebar-accent-foreground"],
  ["sidebar-primary", "bg-sidebar-primary", "text-sidebar-primary-foreground"],
];

const LINES: [name: string, fill: string][] = [
  ["foreground", "bg-foreground"],
  ["muted-foreground", "bg-muted-foreground"],
  ["border", "bg-border"],
  ["input", "bg-input"],
  ["ring", "bg-ring"],
  ["chart-1", "bg-chart-1"],
  ["chart-2", "bg-chart-2"],
  ["chart-3", "bg-chart-3"],
  ["chart-4", "bg-chart-4"],
  ["chart-5", "bg-chart-5"],
];

const TYPE_SCALE: [name: string, className: string, note: string, sample: string][] = [
  ["text-display", "text-display", "clamp(40–68 px) / 1.05 · 500 · −0.02em", "Агент продаёт, пока вы спите"],
  ["text-h1", "text-h1", "clamp(32–48 px) / 1.1 · 500 · −0.02em", "Как это работает"],
  ["text-h2", "text-h2", "24 px / 1.25 · 600", "Заголовок страницы кабинета"],
  ["text-h3", "text-h3", "18 px / 1.35 · 600", "Заголовок карточки"],
  ["text-lead", "text-lead", "20 px / 1.5 · 400", "Абзац-лид: коротко о том, что получит владелец бизнеса."],
  ["text-body", "text-body", "15 px / 1.55 · 400", "Основной текст и сообщения в диалоге с клиентом."],
  ["text-small", "text-small", "13 px / 1.45 · 400", "Подписи, метаданные, чипы."],
];

const KAZAKH_LINE = "Әлем, сәлем! Ғажайып күн — 12 500 ₸";
const KAZAKH_LETTERS = "Ә ә Ғ ғ Қ қ Ң ң Ө ө Ұ ұ Ү ү Һ һ І і";

const BUTTON_VARIANTS = ["default", "inverse", "secondary", "outline", "ghost", "destructive", "link"] as const;
const BUTTON_SIZES = ["xs", "sm", "default", "lg"] as const;
const ICON_SIZES = ["icon-xs", "icon-sm", "icon", "icon-lg"] as const;

const CHANNELS = [
  { value: "whatsapp", label: "WhatsApp" },
  { value: "instagram", label: "Instagram" },
  { value: "telegram", label: "Telegram" },
];

const DEALS = [
  { client: "Айгерім Сұлтанова", channel: "WhatsApp", sum: "45 000 ₸", tone: "success", status: "Оплачен" },
  { client: "Данияр Қасымов", channel: "Instagram", sum: "12 500 ₸", tone: "warning", status: "Ждёт оплаты" },
  { client: "Мария Иванова", channel: "Telegram", sum: "128 900 ₸", tone: "destructive", status: "Отказ" },
  { client: "Нұрлан Әбенов", channel: "Виджет", sum: "7 300 ₸", tone: "neutral", status: "Черновик" },
] as const;

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-h2">{title}</h2>
        {hint ? <p className="max-w-prose text-small text-muted-foreground">{hint}</p> : null}
      </div>
      {children}
    </section>
  );
}

function Swatch({ name, fill, text }: { name: string; fill: string; text?: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className={`flex h-16 items-end rounded-lg border px-3 py-2 text-small font-medium ${fill} ${text ?? ""}`}>
        {text ? "Текст Аа 123" : null}
      </div>
      <code className="font-mono text-xs text-muted-foreground">--{name}</code>
    </div>
  );
}

export default function DevTokensPage() {
  if (process.env.NODE_ENV === "production") notFound();

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[75rem] flex-col gap-12 px-4 py-6 sm:px-6 lg:py-10">
      <header className="flex items-center justify-between gap-4">
        <Logo />
        <div className="flex items-center gap-2">
          <Logo showName={false} className="text-sm" />
          <ThemeToggle />
        </div>
      </header>

      <div className="flex flex-col gap-3">
        <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-accent px-3 py-1 text-small font-medium text-accent-foreground">
          <SparklesIcon className="size-3.5" />
          Только для разработки
        </span>
        <h1 className="text-h1 text-balance">
          Дизайн-токены: один{" "}
          <span className="rounded-lg bg-primary px-[0.2em] text-primary-foreground">core-цвет</span>, две темы
        </h1>
        <p className="max-w-[40rem] text-lead text-pretty text-muted-foreground">
          Все цвета выводятся из трёх чисел бренда в src/styles/tokens.css. Здесь видно, как токены выглядят в
          компонентах; контраст и охват sRGB проверяет tests/unit/tokens.test.ts.
        </p>
      </div>

      <Section title="Цвета" hint="Поверхности с текстом, который на них кладётся, и «линейные» цвета: текст, рамки, фокус, ряды графиков.">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {SURFACES.map(([name, fill, text]) => (
            <Swatch key={name} name={name} fill={fill} text={text} />
          ))}
        </div>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {LINES.map(([name, fill]) => (
            <Swatch key={name} name={name} fill={fill} />
          ))}
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          {(
            [
              ["success", "bg-success/12", "text-success"],
              ["warning", "bg-warning/14", "text-warning"],
              ["destructive", "bg-destructive/12", "text-destructive"],
            ] as const
          ).map(([name, fill, icon]) => (
            <div key={name} className={cn("flex items-center gap-3 rounded-lg p-3", fill)}>
              <TriangleAlertIcon className={cn("size-5 shrink-0", icon)} />
              <span className="text-small">
                Бледная подложка и иконка <code className="font-mono">--{name}</code>, слово — основным цветом текста
              </span>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Типографика" hint="Onest для интерфейса, Geist Mono для кода и сумм. Казахские буквы и знак тенге — в обоих начертаниях.">
        <div className="flex flex-col divide-y rounded-card bg-card ring-1 ring-border">
          {TYPE_SCALE.map(([name, className, note, sample]) => (
            <div key={name} className="grid gap-2 p-5 md:grid-cols-[14rem_1fr] md:gap-6">
              <div className="flex flex-col gap-0.5">
                <code className="font-mono text-xs text-foreground">{name}</code>
                <span className="text-xs text-muted-foreground">{note}</span>
              </div>
              <div className="flex min-w-0 flex-col gap-1">
                <p className={`${className} text-pretty`}>{sample}</p>
                <p className={`${className} text-pretty text-muted-foreground`}>{KAZAKH_LINE}</p>
              </div>
            </div>
          ))}
          <div className="grid gap-2 p-5 md:grid-cols-[14rem_1fr] md:gap-6">
            <div className="flex flex-col gap-0.5">
              <code className="font-mono text-xs text-foreground">font-mono</code>
              <span className="text-xs text-muted-foreground">Geist Mono; ₸ берётся из Onest</span>
            </div>
            <div className="flex min-w-0 flex-col gap-1 font-mono text-sm">
              <p>sk_live_4f9a…c21e · id 01JABCDEF · 1 234 567,89 ₸</p>
              <p className="text-muted-foreground">{KAZAKH_LETTERS}</p>
            </div>
          </div>
          <div className="grid gap-2 p-5 md:grid-cols-[14rem_1fr] md:gap-6">
            <div className="flex flex-col gap-0.5">
              <code className="font-mono text-xs text-foreground">tabular-nums</code>
              <span className="text-xs text-muted-foreground">цифры в таблицах и счётчиках</span>
            </div>
            <div className="flex w-fit flex-col text-right text-body tabular-nums">
              <span>1 111 111 ₸</span>
              <span>9 080 706 ₸</span>
              <span>12 500 ₸</span>
            </div>
          </div>
        </div>
      </Section>

      <Section title="Кнопки" hint="«Пилюли». Обычная — 40 px, крупная — 44 px; маленькие — для плотных панелей кабинета.">
        <div className="flex flex-col gap-4 rounded-card bg-card p-5 ring-1 ring-border">
          {BUTTON_VARIANTS.map((variant) => (
            <div key={variant} className="flex flex-wrap items-center gap-3">
              <code className="w-24 shrink-0 font-mono text-xs text-muted-foreground">{variant}</code>
              {BUTTON_SIZES.map((size) => (
                <Button key={size} variant={variant} size={size}>
                  {size === "lg" ? "Создать агента" : "Кнопка"}
                  {size === "lg" ? <ArrowRightIcon data-icon="inline-end" /> : null}
                </Button>
              ))}
              <Button variant={variant} disabled>
                Недоступна
              </Button>
            </div>
          ))}
          <div className="flex flex-wrap items-center gap-3">
            <code className="w-24 shrink-0 font-mono text-xs text-muted-foreground">icon</code>
            {ICON_SIZES.map((size) => (
              <Button key={size} variant="outline" size={size} aria-label={`Добавить (${size})`}>
                <PlusIcon />
              </Button>
            ))}
            <Button size="icon" aria-label="Добавить">
              <PlusIcon />
            </Button>
            <Button variant="ghost" size="icon" aria-label="Ещё">
              <MoreHorizontalIcon />
            </Button>
            <Button disabled>
              <Spinner data-icon="inline-start" />
              Сохраняю…
            </Button>
          </div>
        </div>
      </Section>

      <Section title="Поля" hint="Рамка --input (не ниже 3:1 к фону), радиус 12 px, высота 40 px. Фокус — кольцо --ring 2 px со смещением.">
        <div className="grid gap-6 rounded-card bg-card p-5 ring-1 ring-border md:grid-cols-2">
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="dev-site">Сайт или Instagram</FieldLabel>
              <Input id="dev-site" placeholder="salon-aru.kz" />
              <FieldDescription>Агент прочитает страницы и соберёт услуги и цены.</FieldDescription>
            </Field>
            <Field data-invalid="true">
              <FieldLabel htmlFor="dev-phone">Телефон</FieldLabel>
              <Input id="dev-phone" defaultValue="+7 700" aria-invalid="true" aria-describedby="dev-phone-error" />
              <FieldError id="dev-phone-error">Введите номер полностью: +7 и 10 цифр.</FieldError>
            </Field>
            <Field>
              <FieldLabel htmlFor="dev-disabled">Недоступное поле</FieldLabel>
              <Input id="dev-disabled" defaultValue="Только чтение" disabled />
            </Field>
            <Field>
              <FieldLabel htmlFor="dev-search">Поиск с иконкой</FieldLabel>
              <InputGroup>
                <InputGroupAddon>
                  <SearchIcon />
                </InputGroupAddon>
                <InputGroupInput id="dev-search" placeholder="Имя, телефон или тег" />
                <InputGroupAddon align="inline-end">
                  <Kbd>Ctrl K</Kbd>
                </InputGroupAddon>
              </InputGroup>
            </Field>
          </FieldGroup>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="dev-about">О бизнесе</FieldLabel>
              <Textarea id="dev-about" placeholder="Салон красоты в Алматы, работаем с 10:00 до 21:00…" />
            </Field>
            <Field>
              <FieldLabel htmlFor="dev-channel">Канал</FieldLabel>
              <Select defaultValue="whatsapp" items={CHANNELS}>
                <SelectTrigger id="dev-channel" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CHANNELS.map((channel) => (
                    <SelectItem key={channel.value} value={channel.value}>
                      {channel.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
              <label className="flex items-center gap-2 text-sm">
                <Checkbox defaultChecked /> Согласие получено
              </label>
              <label className="flex items-center gap-2 text-sm">
                <Checkbox /> Без рассылок
              </label>
              <label className="flex items-center gap-2 text-sm">
                <Switch defaultChecked /> Агент включён
              </label>
              <label className="flex items-center gap-2 text-sm">
                <Switch /> Ночной режим
              </label>
            </div>
            <RadioGroup defaultValue="agent" className="flex flex-wrap gap-x-6 gap-y-3" aria-label="Кто отвечает">
              <label className="flex items-center gap-2 text-sm">
                <RadioGroupItem value="agent" /> Отвечает агент
              </label>
              <label className="flex items-center gap-2 text-sm">
                <RadioGroupItem value="human" /> Отвечаю я
              </label>
            </RadioGroup>
            <Field>
              <FieldLabel>Оклад менеджера</FieldLabel>
              <Slider defaultValue={[40]} aria-label="Оклад менеджера" />
            </Field>
          </FieldGroup>
        </div>
      </Section>

      <Section title="Статусы и метки" hint="Статус — всегда иконка + слово: цвет только у иконки и бледной подложки.">
        <div className="flex flex-col gap-4 rounded-card bg-card p-5 ring-1 ring-border">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge tone="success">Оплачен</StatusBadge>
            <StatusBadge tone="warning">Ждёт оплаты</StatusBadge>
            <StatusBadge tone="destructive">Отказ</StatusBadge>
            <StatusBadge tone="neutral">Не подключено</StatusBadge>
            <StatusBadge tone="info">Симулятор</StatusBadge>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge>Новый</Badge>
            <Badge variant="secondary">Демо</Badge>
            <Badge variant="outline">Тест</Badge>
            <Badge variant="destructive">
              <TriangleAlertIcon />
              Лимит исчерпан
            </Badge>
            <Badge variant="ghost">Черновик</Badge>
            <Kbd>Esc</Kbd>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <Alert>
              <BotIcon />
              <AlertTitle>Отвечает агент</AlertTitle>
              <AlertDescription>Вы можете взять диалог на себя в любой момент.</AlertDescription>
            </Alert>
            <Alert variant="destructive">
              <TriangleAlertIcon />
              <AlertTitle>Окно 24 часа закрыто</AlertTitle>
              <AlertDescription>Написать клиенту можно только шаблоном.</AlertDescription>
            </Alert>
          </div>
        </div>
      </Section>

      <Section title="Карточки и поверхности" hint="Карточки кабинета — 16 px, блоки лендинга — 24 px. Разделение тоном и тонкой линией, без теней.">
        <div className="grid gap-4 lg:grid-cols-3">
          <Card className="self-start">
            <CardHeader>
              <CardTitle>Час закрытия</CardTitle>
              <CardDescription>Сводка за сегодня придёт в 20:00</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <Progress value={60}>
                <ProgressLabel>Тестовые диалоги</ProgressLabel>
                <span className="ml-auto text-sm text-muted-foreground tabular-nums">6 из 10</span>
              </Progress>
              <div className="flex items-center gap-3">
                <Avatar>
                  <AvatarFallback>АС</AvatarFallback>
                </Avatar>
                <div className="flex min-w-0 flex-col">
                  <span className="truncate text-sm font-medium">Айгерім Сұлтанова</span>
                  <span className="text-small text-muted-foreground">готова платить · 45 000 ₸</span>
                </div>
              </div>
              <div className="flex flex-col gap-2">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-4 w-1/2" />
              </div>
            </CardContent>
            <CardFooter className="justify-end gap-2">
              <Button variant="ghost" size="sm">
                Архив
              </Button>
              <Button size="sm">Прислать сейчас</Button>
            </CardFooter>
          </Card>

          <div className="flex flex-col gap-4 rounded-hero bg-muted p-6">
            <span className="flex size-10 items-center justify-center rounded-full bg-primary text-primary-foreground">
              <BotIcon className="size-5" />
            </span>
            <h3 className="text-h3">Фича-карточка лендинга</h3>
            <p className="text-body text-muted-foreground">Фон --muted, радиус 24 px, внутри — белая мини-карточка с куском интерфейса.</p>
            <div className="flex flex-col gap-2 rounded-card bg-card p-4">
              <div className="w-fit max-w-[85%] rounded-lg bg-muted px-3 py-2 text-sm">Сколько стоит маникюр?</div>
              <div className="ml-auto w-fit max-w-[85%] rounded-lg bg-accent px-3 py-2 text-sm text-accent-foreground">
                Классический — 7 000 ₸. Записать вас на завтра?
              </div>
              <div className="ml-auto w-fit max-w-[85%] rounded-lg bg-primary px-3 py-2 text-sm text-primary-foreground">
                Оператор: подтверждаю запись на 15:00
              </div>
            </div>
          </div>

          <div className="flex flex-col justify-between gap-8 rounded-hero bg-inverse p-6 text-inverse-foreground">
            <h3 className="text-h3">Инверсная плитка bento</h3>
            <div className="flex flex-col gap-3">
              <p className="text-display tabular-nums">24/7</p>
              <p className="text-body opacity-80">Тон --inverse слегка окрашен в оттенок бренда и перекрашивается вместе с ним.</p>
              <Button variant="secondary" className="w-fit">
                Подробнее
              </Button>
            </div>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <Empty className="border bg-card">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <InboxIcon />
              </EmptyMedia>
              <EmptyTitle>Диалогов пока нет</EmptyTitle>
              <EmptyDescription>Здесь появятся переписки с клиентами из подключённых каналов.</EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button variant="outline">Подключить канал</Button>
            </EmptyContent>
          </Empty>
          <div className="flex flex-col gap-4 rounded-card bg-card p-5 ring-1 ring-border">
            <Tabs defaultValue="today">
              <TabsList>
                <TabsTrigger value="today">Сегодня</TabsTrigger>
                <TabsTrigger value="archive">Архив</TabsTrigger>
                <TabsTrigger value="week">Неделя</TabsTrigger>
              </TabsList>
              <TabsContent value="today" className="text-muted-foreground">
                Сегмент-переключатель: «пилюля» без тени, активная вкладка — на --card.
              </TabsContent>
              <TabsContent value="archive" className="text-muted-foreground">
                Архив сводок.
              </TabsContent>
              <TabsContent value="week" className="text-muted-foreground">
                Недельный отчёт.
              </TabsContent>
            </Tabs>
            <Tabs defaultValue="services">
              <TabsList variant="line">
                <TabsTrigger value="services">Услуги и цены</TabsTrigger>
                <TabsTrigger value="faq">FAQ</TabsTrigger>
                <TabsTrigger value="rules">Правила</TabsTrigger>
              </TabsList>
            </Tabs>
            <div className="flex flex-wrap items-center gap-4">
              <div className="size-14 rounded-lg bg-muted" title="rounded-lg, 12 px" />
              <div className="size-14 rounded-card bg-muted" title="rounded-card, 16 px" />
              <div className="size-14 rounded-hero bg-muted" title="rounded-hero, 24 px" />
              <div className="h-14 w-24 rounded-full bg-muted" title="rounded-full" />
              <div className="flex h-14 items-center rounded-lg bg-card px-4 text-small shadow-float ring-1 ring-border">shadow-float</div>
            </div>
          </div>
        </div>
      </Section>

      <Section title="Парящие слои" hint="Единственная тень проекта — shadow-float: диалог, выезжающая панель, поповер, выпадающее меню.">
        <div className="flex flex-wrap items-center gap-3 rounded-card bg-card p-5 ring-1 ring-border">
          <Dialog>
            <DialogTrigger render={<Button variant="outline" data-testid="open-dialog" />}>Открыть диалог</DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Пригласить участника</DialogTitle>
                <DialogDescription>Менеджер увидит диалоги и сделки, но не сможет менять тариф и удалять данные.</DialogDescription>
              </DialogHeader>
              <Field>
                <FieldLabel htmlFor="dev-invite">Почта</FieldLabel>
                <Input id="dev-invite" type="email" placeholder="manager@salon.kz" />
              </Field>
              <DialogFooter>
                <DialogClose render={<Button variant="ghost" />}>Отмена</DialogClose>
                <Button>Отправить приглашение</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          <Sheet>
            <SheetTrigger render={<Button variant="outline" data-testid="open-sheet" />}>Открыть панель</SheetTrigger>
            <SheetContent>
              <SheetHeader>
                <SheetTitle>Карточка клиента</SheetTitle>
                <SheetDescription>Выезжающая панель: на планшете сюда уезжает карточка клиента из инбокса.</SheetDescription>
              </SheetHeader>
              <div className="flex flex-col gap-3 px-5">
                <StatusBadge tone="success">Согласие получено</StatusBadge>
                <p className="text-body text-muted-foreground">+7 700 123 45 67 · Алматы</p>
              </div>
            </SheetContent>
          </Sheet>

          <Popover>
            <PopoverTrigger render={<Button variant="outline" data-testid="open-popover" />}>Открыть поповер</PopoverTrigger>
            <PopoverContent align="start">
              <PopoverHeader>
                <PopoverTitle>Лимит диалогов</PopoverTitle>
                <PopoverDescription>Использовано 412 из 500 в этом месяце.</PopoverDescription>
              </PopoverHeader>
              <Progress value={82} />
            </PopoverContent>
          </Popover>

          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="outline" data-testid="open-menu" />}>Открыть меню</DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="min-w-48">
              <DropdownMenuItem>Открыть диалог</DropdownMenuItem>
              <DropdownMenuItem>Взять на себя</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive">Удалить</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <Tooltip>
            <TooltipTrigger render={<Button variant="ghost" />}>Подсказка при наведении</TooltipTrigger>
            <TooltipContent>Подсказка — на инверсном тоне</TooltipContent>
          </Tooltip>
        </div>
      </Section>

      <Section title="Таблица" hint="Без зебры, строки 48 px, заголовки мелким серым, цифры — tabular-nums, статус — иконка + слово.">
        <div className="overflow-hidden rounded-card bg-card ring-1 ring-border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Клиент</TableHead>
                <TableHead>Канал</TableHead>
                <TableHead>Статус</TableHead>
                <TableHead className="text-right">Сумма</TableHead>
                <TableHead className="w-12">
                  <span className="sr-only">Действия</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {DEALS.map((deal) => (
                <TableRow key={deal.client}>
                  <TableCell className="font-medium">{deal.client}</TableCell>
                  <TableCell className="text-muted-foreground">{deal.channel}</TableCell>
                  <TableCell>
                    <StatusBadge tone={deal.tone}>{deal.status}</StatusBadge>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{deal.sum}</TableCell>
                  <TableCell>
                    <Button variant="ghost" size="icon-sm" aria-label={`Действия: ${deal.client}`}>
                      <MoreHorizontalIcon />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </Section>
    </div>
  );
}
