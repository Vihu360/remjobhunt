import { prisma } from "./db.ts";
import type { SubscriberKind } from "./generated/prisma/client.ts";

/** Saves a signup. Signing up twice for the same list is fine and changes nothing. */
export async function addSubscriber(email: string, kind: SubscriberKind) {
  await prisma.subscriber.upsert({
    where: { email_kind: { email: email.toLowerCase(), kind } },
    create: { email: email.toLowerCase(), kind },
    update: {},
  });
}
