import {
  SUPPORT_TOPIC_LABELS,
  supportMessageSchema,
  type SupportMessageInput,
} from '@urcst/shared';
import { Router } from 'express';
import { prisma } from '../db';
import type { Mailer } from '../lib/mailer';
import { notifyAdmins } from '../lib/notify';
import { currentUser } from '../middleware/auth';
import { supportLimiter } from '../middleware/rateLimit';
import { validate } from '../middleware/validate';

/** Contact support. Guests can use it too. The message goes to the support team by email. */
export function supportRouter(mailer: Mailer) {
  const router = Router();

  router.post('/', supportLimiter(), validate(supportMessageSchema), async (req, res) => {
    const sender = await currentUser(req, res);
    const message = req.body as SupportMessageInput;

    const topic = SUPPORT_TOPIC_LABELS[message.topic].toLowerCase();

    // Saved first, so the support team has it in the admin inbox even if the email fails.
    await prisma.$transaction(async (tx) => {
      const saved = await tx.supportMessage.create({
        data: { ...message, userId: sender?.id ?? null },
      });
      await tx.activityLog.create({
        data: {
          actorId: sender?.id,
          action: 'SUPPORT_MESSAGE_SENT',
          targetType: 'SupportMessage',
          targetId: saved.id,
          text: `${message.name} contacted support about ${topic}`,
        },
      });
      await notifyAdmins(tx, {
        type: 'SUPPORT_RECEIVED',
        text: `New support message from ${message.name} about ${topic}.`,
        link: `/admin/support/${saved.id}`,
      });
    });
    await mailer.sendSupportMessage(message);
    res.status(201).json({ ok: true });
  });

  return router;
}
