/** Чтение переписки для инбокса. Только через слой воркспейса. */
import { tenantDb } from "@/server/db/tenant";

const CONVERSATIONS_LIMIT = 100;
const MESSAGES_LIMIT = 200;

export async function listConversations(workspaceId: string) {
  const db = tenantDb(workspaceId);
  const conversations = await db.conversation.findMany({
    orderBy: { lastMessageAt: "desc" },
    take: CONVERSATIONS_LIMIT,
    select: {
      id: true,
      lastMessageAt: true,
      lastMessagePreview: true,
      contactId: true,
      channelId: true,
    },
  });
  if (conversations.length === 0) return [];

  // Связанные записи читаем отдельными запросами через слой воркспейса, а не вложенным include.
  const [contacts, channels, identities] = await Promise.all([
    db.contact.findMany({ where: { id: { in: conversations.map((c) => c.contactId) } }, select: { id: true, name: true, phone: true } }),
    db.channel.findMany({
      where: { id: { in: [...new Set(conversations.map((c) => c.channelId))] } },
      select: { id: true, type: true, impl: true, name: true, status: true },
    }),
    db.contactIdentity.findMany({
      where: { contactId: { in: conversations.map((c) => c.contactId) } },
      select: { contactId: true, channelId: true, externalUserId: true, displayName: true },
    }),
  ]);
  const contactById = new Map(contacts.map((contact) => [contact.id, contact]));
  const channelById = new Map(channels.map((channel) => [channel.id, channel]));

  return conversations.flatMap((conversation) => {
    const channel = channelById.get(conversation.channelId);
    const contact = contactById.get(conversation.contactId);
    if (!channel || !contact) return [];
    const identity = identities.find((item) => item.contactId === contact.id && item.channelId === channel.id);
    return [
      {
        id: conversation.id,
        lastMessageAt: conversation.lastMessageAt,
        preview: conversation.lastMessagePreview,
        channel,
        contact: {
          id: contact.id,
          name: contact.name ?? identity?.displayName ?? null,
          phone: contact.phone,
          handle: identity?.externalUserId ?? null,
        },
      },
    ];
  });
}

export type ConversationListItem = Awaited<ReturnType<typeof listConversations>>[number];

export async function listMessages(workspaceId: string, conversationId: string) {
  const messages = await tenantDb(workspaceId).message.findMany({
    where: { conversationId },
    orderBy: { sentAt: "desc" },
    take: MESSAGES_LIMIT,
    select: { id: true, direction: true, author: true, kind: true, text: true, mediaType: true, sentAt: true },
  });
  return messages.reverse();
}

export type MessageItem = Awaited<ReturnType<typeof listMessages>>[number];
