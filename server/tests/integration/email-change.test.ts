import { beforeEach, describe, expect, it, vi } from 'vitest';
import { prisma } from '../../src/config/prisma.js';
import { OTP_MAX_ATTEMPTS, OTP_RESEND_COOLDOWN_MS } from '../../src/utils/otp.js';
import {
  requestEmailChange,
  resendEmailChangeOtp,
  verifyEmailChange,
} from '../../src/services/email-change.service.js';
import { createTenant } from '../helpers/factories.js';

interface CapturedEmail {
  to: string;
  subject: string;
  text: string;
  html: string;
}

const sentEmails = vi.hoisted(() => [] as CapturedEmail[]);

vi.mock('../../src/utils/mailer.js', () => ({
  isEmailConfigured: () => true,
  sendEmail: vi.fn(async (params: CapturedEmail) => {
    sentEmails.push(params);
  }),
}));

const CURRENT = 'current@email-change.test';
const NEXT = 'next@email-change.test';

function lastCodeFor(email: string): string {
  const mail = [...sentEmails].reverse().find((message) => message.to === email);
  if (!mail) throw new Error(`No OTP email captured for ${email}`);
  const match = mail.text.match(/\b(\d{6})\b/);
  if (!match) throw new Error('No 6-digit code in the email body');
  return match[1];
}

function wrongCode(code: string): string {
  return code === '111111' ? '222222' : '111111';
}

async function startChange(userId: string, newEmail = NEXT) {
  return requestEmailChange({ userId, newEmail });
}

describe('secure email change with two-step OTP', () => {
  beforeEach(() => {
    sentEmails.length = 0;
  });

  it('changes the email only after both codes are verified', async () => {
    const { ownerId } = await createTenant({ ownerEmail: CURRENT });

    const dispatch = await startChange(ownerId);
    expect(dispatch).toEqual({
      newEmail: NEXT,
      step: 'VERIFY_CURRENT',
      expiresInSeconds: 300,
      resendAfterSeconds: 60,
    });

    // Only the current email got a code, and the login email is unchanged.
    expect(sentEmails).toHaveLength(1);
    expect(sentEmails[0].to).toBe(CURRENT);
    expect((await prisma.user.findUnique({ where: { id: ownerId } }))?.email).toBe(CURRENT);

    const currentCode = lastCodeFor(CURRENT);
    const stored = await prisma.emailChangeRequest.findFirst({ where: { userId: ownerId } });
    expect(stored?.currentCodeHash).toMatch(/^[0-9a-f]{64}$/);
    expect(stored?.currentCodeHash).not.toContain(currentCode);

    const step1 = await verifyEmailChange({ userId: ownerId, code: currentCode });
    expect(step1).toMatchObject({
      completed: false,
      step: 'VERIFY_NEW',
      newEmail: NEXT,
    });
    // A code now went to the new email; the login email is still unchanged.
    expect(sentEmails).toHaveLength(2);
    expect(sentEmails[1].to).toBe(NEXT);
    expect((await prisma.user.findUnique({ where: { id: ownerId } }))?.email).toBe(CURRENT);

    const newCode = lastCodeFor(NEXT);
    const step2 = await verifyEmailChange({ userId: ownerId, code: newCode });
    expect(step2.completed).toBe(true);
    expect(step2.user?.email).toBe(NEXT);
    expect((await prisma.user.findUnique({ where: { id: ownerId } }))?.email).toBe(NEXT);

    // Single-use: the verified request cannot be replayed.
    await expect(verifyEmailChange({ userId: ownerId, code: newCode })).rejects.toMatchObject({
      statusCode: 400,
    });
  });

  it('rejects an already registered email and sends no code', async () => {
    const { ownerId } = await createTenant({ ownerEmail: CURRENT });
    await createTenant({ ownerEmail: NEXT });

    await expect(startChange(ownerId)).rejects.toMatchObject({ statusCode: 409 });
    expect(sentEmails).toHaveLength(0);
    expect(await prisma.emailChangeRequest.count({ where: { userId: ownerId } })).toBe(0);
  });

  it('rejects the current email as the new email', async () => {
    const { ownerId } = await createTenant({ ownerEmail: CURRENT });
    await expect(startChange(ownerId, CURRENT)).rejects.toMatchObject({ statusCode: 400 });
    expect(sentEmails).toHaveLength(0);
  });

  it('rejects a wrong code and locks the step after too many attempts', async () => {
    const { ownerId } = await createTenant({ ownerEmail: CURRENT });
    await startChange(ownerId);
    const realCode = lastCodeFor(CURRENT);

    for (let attempt = 1; attempt <= OTP_MAX_ATTEMPTS; attempt += 1) {
      await expect(
        verifyEmailChange({ userId: ownerId, code: wrongCode(realCode) }),
      ).rejects.toMatchObject({ statusCode: 400 });
    }

    await expect(verifyEmailChange({ userId: ownerId, code: realCode })).rejects.toMatchObject({
      statusCode: 400,
    });
    // Still step 1: no code went to the new email and the email is unchanged.
    expect(sentEmails).toHaveLength(1);
    expect((await prisma.user.findUnique({ where: { id: ownerId } }))?.email).toBe(CURRENT);
  });

  it('rejects an expired code', async () => {
    const { ownerId } = await createTenant({ ownerEmail: CURRENT });
    await startChange(ownerId);
    const code = lastCodeFor(CURRENT);

    await prisma.emailChangeRequest.updateMany({
      where: { userId: ownerId },
      data: { currentExpiresAt: new Date(Date.now() - 1000) },
    });

    await expect(verifyEmailChange({ userId: ownerId, code })).rejects.toMatchObject({
      statusCode: 400,
      message: expect.stringContaining('expired'),
    });
  });

  it('enforces the resend cooldown and invalidates the previous code', async () => {
    const { ownerId } = await createTenant({ ownerEmail: CURRENT });
    await startChange(ownerId);
    const firstCode = lastCodeFor(CURRENT);

    await expect(
      resendEmailChangeOtp({ userId: ownerId, step: 'VERIFY_CURRENT' }),
    ).rejects.toMatchObject({ statusCode: 429 });

    await prisma.emailChangeRequest.updateMany({
      where: { userId: ownerId },
      data: { currentLastSentAt: new Date(Date.now() - OTP_RESEND_COOLDOWN_MS - 1000) },
    });

    const dispatch = await resendEmailChangeOtp({ userId: ownerId, step: 'VERIFY_CURRENT' });
    expect(dispatch.step).toBe('VERIFY_CURRENT');

    const secondCode = lastCodeFor(CURRENT);
    if (secondCode !== firstCode) {
      await expect(
        verifyEmailChange({ userId: ownerId, code: firstCode }),
      ).rejects.toMatchObject({ statusCode: 400 });
    }
    // The newest code still works.
    await expect(verifyEmailChange({ userId: ownerId, code: secondCode })).resolves.toMatchObject({
      step: 'VERIFY_NEW',
    });
  });

  it('refuses to verify the new-email step before the current email is confirmed', async () => {
    const { ownerId } = await createTenant({ ownerEmail: CURRENT });
    await startChange(ownerId);

    await expect(
      resendEmailChangeOtp({ userId: ownerId, step: 'VERIFY_NEW' }),
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  it('refuses the change if the new email is taken between the two steps', async () => {
    const { ownerId } = await createTenant({ ownerEmail: CURRENT });
    await startChange(ownerId);
    const currentCode = lastCodeFor(CURRENT);
    await verifyEmailChange({ userId: ownerId, code: currentCode });
    const newCode = lastCodeFor(NEXT);

    // Someone else claims the new address while the code is still open.
    await createTenant({ ownerEmail: NEXT });

    await expect(verifyEmailChange({ userId: ownerId, code: newCode })).rejects.toMatchObject({
      statusCode: 409,
    });
    expect((await prisma.user.findUnique({ where: { id: ownerId } }))?.email).toBe(CURRENT);
  });
});
