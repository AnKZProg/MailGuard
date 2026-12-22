"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { trashMessageById } from "@/lib/mail/trash";
import { quarantineMessage } from "@/lib/quarantine/quarantine";
import { MessageGoneError, RestoreFailedError, restoreMessage } from "@/lib/quarantine/restore";
import { blockSenderPermanently } from "@/lib/policy/block-sender";
import { correctVerdict, learnQuietly } from "@/lib/classify/correct-verdict";
import type { Verdict } from "@prisma/client";
import { assertId, assertScope, type SenderScope } from "@/lib/http/action-input";

const VERDICTS: readonly Verdict[] = ["LEGITIMATE", "NEWSLETTER", "SPAM", "PHISHING"];

function assertMessageId(messageId: unknown): asserts messageId is string {
  assertId(messageId, "Identifiant de message");
}

async function writeAuditLog(action: string, accountId: string, messageIds: string[]) {
  await db.auditLog.create({ data: { actor: "USER", action, accountId, messageIds: JSON.stringify(messageIds) } });
}

export async function quarantineNow(messageId: string): Promise<void> {
  assertMessageId(messageId);
  await quarantineMessage(messageId, "spam");
  await learnQuietly(messageId, "SPAM");
  revalidatePath("/");
  revalidatePath("/quarantine");
}

/** `gone`: the mailbox no longer has the mail, so it left the quarantine list too. */
export type RestoreResult = { ok: true } | { ok: false; gone: boolean; message: string };

export async function restoreNow(messageId: string): Promise<RestoreResult> {
  assertMessageId(messageId);
  try {
    await restoreMessage(messageId);
  } catch (err) {
    console.error("[restore]", err);
    revalidatePath("/quarantine");
    // Returned, not thrown: production hides the message of an error thrown by an action.
    const message = err instanceof RestoreFailedError ? err.message : "Restauration impossible pour l'instant, réessaie dans un instant.";
    return { ok: false, gone: err instanceof MessageGoneError, message };
  }
  await learnQuietly(messageId, "LEGITIMATE");
  revalidatePath("/");
  revalidatePath("/quarantine");
  return { ok: true };
}

export async function trashNow(messageId: string): Promise<void> {
  assertMessageId(messageId);
  await trashMessageById(messageId);
  revalidatePath("/");
}

export async function toggleRead(messageId: string, isRead: boolean): Promise<void> {
  assertMessageId(messageId);
  if (typeof isRead !== "boolean") throw new Error("Valeur invalide");
  await db.message.update({ where: { id: messageId }, data: { isRead } });
  revalidatePath("/");
}

export async function allowSender(messageId: string, scope: SenderScope): Promise<void> {
  assertMessageId(messageId);
  assertScope(scope);
  const message = await db.message.findUniqueOrThrow({ where: { id: messageId } });
  const pattern = scope === "ADDRESS" ? message.fromAddress : message.fromDomain;
  const existing = await db.senderPolicy.findFirst({ where: { scope, pattern, accountId: message.accountId } });
  if (!existing) {
    await db.senderPolicy.create({ data: { scope, pattern, verdict: "ALLOW", accountId: message.accountId } });
  } else if (existing.verdict !== "ALLOW") {
    await db.senderPolicy.update({ where: { id: existing.id }, data: { verdict: "ALLOW" } });
  }
  await writeAuditLog("allow_sender", message.accountId, [messageId]);
  await learnQuietly(messageId, "LEGITIMATE");
  revalidatePath("/");
}

/**
 * Blocks the sender locally (SenderPolicy) and, best effort, installs a
 * server-side Gmail filter / Outlook rule so the provider itself intercepts
 * future mail from this pattern — see blockSenderPermanently.
 */
export async function blockSender(messageId: string, scope: SenderScope): Promise<void> {
  assertMessageId(messageId);
  assertScope(scope);
  const message = await db.message.findUniqueOrThrow({ where: { id: messageId } });
  const pattern = scope === "ADDRESS" ? message.fromAddress : message.fromDomain;
  await blockSenderPermanently(message.accountId, scope, pattern);
  await writeAuditLog("block_sender", message.accountId, [messageId]);
  await learnQuietly(messageId, "SPAM");
  revalidatePath("/");
}

/** "Ce mail est en fait…" — trains the local learner and moves the message accordingly. */
export async function correctVerdictAction(messageId: string, verdict: Verdict): Promise<void> {
  assertMessageId(messageId);
  if (!VERDICTS.includes(verdict)) throw new Error("Verdict inconnu");
  await correctVerdict(messageId, verdict);
  revalidatePath("/");
  revalidatePath("/quarantine");
}
