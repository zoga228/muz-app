/**
 * `channels.inbound` — входящее событие WhatsApp или Instagram превращается в сообщение диалога.
 * Вся логика и её тесты — в `src/server/channels/process-inbound.ts`.
 */
import { processInboundEvent } from "@/server/channels/process-inbound";
import type { QueueHandler } from "@/server/queue";

export const handleChannelsInbound: QueueHandler<{ workspaceId: string; eventId: string }> = async (jobs) => {
  for (const job of jobs) {
    await processInboundEvent(job.data.workspaceId, job.data.eventId);
  }
};
