/**
 * Проверки «что пора выполнить»: дожимы, истечение счетов, брони слотов и всё остальное,
 * что срабатывает по времени. Задача `system.due-scan` раз в минуту вызывает каждую
 * зарегистрированную проверку. На этапе 2 список пуст — проверки добавляют следующие этапы.
 *
 * Требования к проверке: работает с «сейчас» из аргумента (а не с часами напрямую) и идемпотентна —
 * повторный запуск в ту же минуту не повторяет действие.
 */
export type DueCheckContext = {
  /** Момент проверки (из общего источника времени). */
  now: Date;
  /** Срабатывает, если задача превысила срок или воркер останавливается. */
  signal?: AbortSignal;
};

export type DueCheck = (context: DueCheckContext) => Promise<void>;

export type DueCheckResult = { name: string; ok: boolean; durationMs: number; error?: unknown };

const checks = new Map<string, DueCheck>();

/** Зарегистрировать проверку. Повторная регистрация того же имени — ошибка программиста. */
export function registerDueCheck(name: string, check: DueCheck): void {
  if (name.trim() === "") throw new Error("registerDueCheck: имя проверки обязательно");
  if (checks.has(name)) throw new Error(`registerDueCheck: проверка «${name}» уже зарегистрирована`);
  checks.set(name, check);
}

export function listDueChecks(): string[] {
  return [...checks.keys()];
}

/** Только для тестов: очистить список проверок. */
export function clearDueChecksForTests(): void {
  checks.clear();
}

/**
 * Выполнить все проверки по очереди. Ошибка одной не мешает остальным:
 * она записывается в журнал и попадает в результат.
 */
export async function runDueChecks(context: DueCheckContext): Promise<DueCheckResult[]> {
  const results: DueCheckResult[] = [];
  for (const [name, check] of checks) {
    if (context.signal?.aborted) break;
    const started = performance.now();
    try {
      await check(context);
      results.push({ name, ok: true, durationMs: Math.round(performance.now() - started) });
    } catch (error) {
      console.error(`[due-scan] проверка «${name}» завершилась ошибкой:`, error);
      results.push({ name, ok: false, durationMs: Math.round(performance.now() - started), error });
    }
  }
  return results;
}
