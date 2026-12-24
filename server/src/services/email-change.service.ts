import type {
  EmailChangeDispatch,
  EmailChangeStep,
  EmailChangeVerification,
} from '@restaurant/shared';
import { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';
import { logger } from '../utils/logger.js';
import { isEmailConfigured, sendEmail } from '../utils/mailer.js';
import {
  generateOtpCode,
  hashOtpCode,
  isOtpExpired,
  otpCodeMatches,
  OTP_MAX_ATTEMPTS,
  OTP_RESEND_COOLDOWN_MS,
  OTP_TTL_MS,
} from '../utils/otp.js';
import { toAuthUser, userAuthSelect } from './user.mapper.js';

/**
 * Secure two-step email change.
 *
 *  1. The user asks for a new email. A 6-digit code goes to the CURRENT login
 *     email. The login email cannot change yet.
 *  2. After the current email code is verified, a second code goes to the NEW
 *     email.
 *  3. Only after the new email code is verified is `User.email` updated.
 *
 * Codes are stored as keyed HMAC hashes only; expiry, resend cooldown and
 * attempt limits are enforced on the server.
 */

const EXPIRES_IN_SECONDS = Math.round(OTP_TTL_MS / 1000);
const RESEND_AFTER_SECONDS = Math.round(OTP_RESEND_COOLDOWN_MS / 1000);

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function dispatch(newEmail: string, step: EmailChangeStep): EmailChangeDispatch {
  return { newEmail, step, expiresInSeconds: EXPIRES_IN_SECONDS, resendAfterSeconds: RESEND_AFTER_SECONDS };
}

function assertWithinCooldown(lastSentAt: Date | null): void {
  if (!lastSentAt) return;
  const elapsedMs = Date.now() - lastSentAt.getTime();
  if (elapsedMs >= OTP_RESEND_COOLDOWN_MS) return;
  const waitSeconds = Math.max(1, Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsedMs) / 1000));
  throw new ApiError(
    429,
    `A verification code was already sent. Try again in ${waitSeconds} second${
      waitSeconds === 1 ? '' : 's'
    }.`,
  );
}

async function assertEmailAvailable(email: string, userId: string): Promise<void> {
  const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (existing && existing.id !== userId) {
    throw ApiError.conflict('An account with this email already exists');
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderEmailChangeOtp(params: {
  name: string;
  code: string;
  target: 'current' | 'new';
  newEmail: string;
}): { subject: string; text: string; html: string } {
  const minutes = Math.round(OTP_TTL_MS / 60_000);
  const year = new Date().getFullYear();
  const intro =
    params.target === 'current'
      ? `You asked to change the login email of your OrderRail account to ${params.newEmail}.`
      : `Your current email was confirmed. Enter this code to finish changing your login email to ${params.newEmail}.`;
  const subject =
    params.target === 'current'
      ? 'Authorize your OrderRail email change'
      : 'Verify your new OrderRail email address';
  const action =
    params.target === 'current'
      ? 'Enter it in Settings > Privacy & Security to authorize the change.'
      : 'Enter it in Settings > Privacy & Security to confirm your new login email.';

  const text = [
    `Hello ${params.name},`,
    '',
    intro,
    '',
    `Your verification code is: ${params.code}`,
    '',
    `It expires in ${minutes} minutes. ${action}`,
    '',
    'If you did not request this, ignore this email and your login email stays the same.',
    'Never share this code — OrderRail staff will never ask for it.',
  ].join('\n');

  const html = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background-color:#f6f1e7;font-family:Arial,Helvetica,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f6f1e7;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background-color:#fffdf8;border-radius:14px;border:1px solid #eadfce;">
          <tr>
            <td style="background-color:#1f3a30;padding:22px 32px;border-radius:14px 14px 0 0;">
              <div style="color:#fffdf8;font-size:18px;font-weight:bold;">OrderRail</div>
              <div style="color:#c65d2d;font-size:12px;margin-top:4px;">Restaurant operations, in order</div>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;">
              <h1 style="margin:0 0 16px;font-size:20px;color:#1f3a30;">Confirm your email change</h1>
              <p style="margin:0 0 8px;font-size:15px;color:#5b4a3a;">Hello ${escapeHtml(params.name)},</p>
              <p style="margin:0 0 24px;font-size:15px;color:#5b4a3a;line-height:1.5;">${escapeHtml(intro)}</p>
              <div style="background-color:#f6f1e7;border:1px dashed #c65d2d;border-radius:10px;padding:20px 0;text-align:center;">
                <span style="font-family:'Courier New',Courier,monospace;font-size:34px;font-weight:bold;letter-spacing:10px;color:#1f3a30;">${params.code}</span>
              </div>
              <p style="margin:24px 0 0;font-size:13px;color:#7a6a59;line-height:1.6;">
                It expires in ${minutes} minutes. ${escapeHtml(action)}<br />
                If you did not request this, ignore this email and your login email stays the same. Never share this code.
              </p>
            </td>
          </tr>
          <tr>
            <td style="background-color:#f6f1e7;padding:16px 32px;border-top:1px solid #eadfce;border-radius:0 0 14px 14px;">
              <p style="margin:0;font-size:12px;color:#8f6f4f;">&copy; ${year} OrderRail</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return { subject, text, html };
}

async function sendOtpEmail(params: {
  to: string;
  name: string;
  code: string;
  target: 'current' | 'new';
  newEmail: string;
}): Promise<void> {
  if (!isEmailConfigured() && env.NODE_ENV === 'production') {
    throw new ApiError(502, 'Email delivery is not configured on this server. Please contact support.');
  }
  const { subject, text, html } = renderEmailChangeOtp(params);
  try {
    await sendEmail({ to: params.to, subject, text, html });
  } catch (error) {
    logger.error('Email change OTP delivery failed', error);
    throw new ApiError(502, 'We could not send the verification email. Please try again.');
  }
}

/**
 * Step 1: validate the requested email and send a code to the current login
 * email. Any older pending request for this user is replaced.
 */
export async function requestEmailChange(params: {
  userId: string;
  newEmail: string;
}): Promise<EmailChangeDispatch> {
  const newEmail = normalizeEmail(params.newEmail);

  const user = await prisma.user.findFirst({
    where: { id: params.userId, status: 'ACTIVE' },
    select: { id: true, name: true, email: true },
  });
  if (!user) {
    throw ApiError.unauthorized('Session is no longer valid');
  }
  if (newEmail === user.email.toLowerCase()) {
    throw ApiError.badRequest('That is already your email address');
  }
  await assertEmailAvailable(newEmail, user.id);

  const code = generateOtpCode();
  await sendOtpEmail({ to: user.email, name: user.name, code, target: 'current', newEmail });

  const now = new Date();
  await prisma.$transaction([
    prisma.emailChangeRequest.deleteMany({ where: { userId: user.id } }),
    prisma.emailChangeRequest.create({
      data: {
        userId: user.id,
        currentEmail: user.email,
        newEmail,
        currentCodeHash: hashOtpCode(user.email, code),
        currentExpiresAt: new Date(now.getTime() + OTP_TTL_MS),
        currentLastSentAt: now,
      },
    }),
  ]);

  return dispatch(newEmail, 'VERIFY_CURRENT');
}

/**
 * Verify a code for the step that is currently open. Step 1 verifies the
 * current email and sends a code to the new email. Step 2 verifies the new
 * email and only then updates the login email.
 */
export async function verifyEmailChange(params: {
  userId: string;
  code: string;
}): Promise<EmailChangeVerification> {
  const code = params.code.trim();

  const pending = await prisma.emailChangeRequest.findFirst({
    where: { userId: params.userId, consumedAt: null },
    orderBy: { createdAt: 'desc' },
  });
  if (!pending) {
    throw ApiError.badRequest('No email change is in progress. Please start again.');
  }

  if (!pending.currentVerifiedAt) {
    if (isOtpExpired(pending.currentExpiresAt)) {
      throw ApiError.badRequest('Your code has expired. Please request a new one.');
    }
    if (pending.currentAttempts >= OTP_MAX_ATTEMPTS) {
      throw ApiError.badRequest('Too many incorrect attempts. Please request a new code.');
    }
    if (!otpCodeMatches(pending.currentEmail, code, pending.currentCodeHash)) {
      const bumped = await prisma.emailChangeRequest.updateMany({
        where: { id: pending.id, currentAttempts: { lt: OTP_MAX_ATTEMPTS } },
        data: { currentAttempts: { increment: 1 } },
      });
      if (bumped.count === 0) {
        throw ApiError.badRequest('Too many incorrect attempts. Please request a new code.');
      }
      const attemptsLeft = OTP_MAX_ATTEMPTS - (pending.currentAttempts + 1);
      throw ApiError.badRequest(
        attemptsLeft > 0
          ? `Incorrect code. ${attemptsLeft} attempt${attemptsLeft === 1 ? '' : 's'} remaining.`
          : 'Too many incorrect attempts. Please request a new code.',
      );
    }

    // The login email is still unchanged. Re-check the target email so the
    // second OTP never goes to an address that is already registered.
    await assertEmailAvailable(pending.newEmail, params.userId);

    const user = await prisma.user.findUnique({
      where: { id: params.userId },
      select: { name: true },
    });
    if (!user) {
      throw ApiError.unauthorized('Session is no longer valid');
    }

    const newCode = generateOtpCode();
    await sendOtpEmail({
      to: pending.newEmail,
      name: user.name,
      code: newCode,
      target: 'new',
      newEmail: pending.newEmail,
    });

    const now = new Date();
    await prisma.emailChangeRequest.update({
      where: { id: pending.id },
      data: {
        currentVerifiedAt: now,
        newCodeHash: hashOtpCode(pending.newEmail, newCode),
        newExpiresAt: new Date(now.getTime() + OTP_TTL_MS),
        newLastSentAt: now,
        newAttempts: 0,
      },
    });

    return {
      completed: false,
      step: 'VERIFY_NEW',
      newEmail: pending.newEmail,
      expiresInSeconds: EXPIRES_IN_SECONDS,
      resendAfterSeconds: RESEND_AFTER_SECONDS,
    };
  }

  // Step 2: verify the code sent to the new email.
  if (!pending.newCodeHash || !pending.newExpiresAt) {
    throw ApiError.badRequest('No email change is in progress. Please start again.');
  }
  if (isOtpExpired(pending.newExpiresAt)) {
    throw ApiError.badRequest('Your code has expired. Please request a new one.');
  }
  if (pending.newAttempts >= OTP_MAX_ATTEMPTS) {
    throw ApiError.badRequest('Too many incorrect attempts. Please request a new code.');
  }
  if (!otpCodeMatches(pending.newEmail, code, pending.newCodeHash)) {
    const bumped = await prisma.emailChangeRequest.updateMany({
      where: { id: pending.id, newAttempts: { lt: OTP_MAX_ATTEMPTS } },
      data: { newAttempts: { increment: 1 } },
    });
    if (bumped.count === 0) {
      throw ApiError.badRequest('Too many incorrect attempts. Please request a new code.');
    }
    const attemptsLeft = OTP_MAX_ATTEMPTS - (pending.newAttempts + 1);
    throw ApiError.badRequest(
      attemptsLeft > 0
        ? `Incorrect code. ${attemptsLeft} attempt${attemptsLeft === 1 ? '' : 's'} remaining.`
        : 'Too many incorrect attempts. Please request a new code.',
    );
  }

  const user = await prisma.user.findFirst({
    where: { id: params.userId, status: 'ACTIVE' },
    select: { id: true, email: true },
  });
  if (!user) {
    throw ApiError.unauthorized('Session is no longer valid');
  }
  if (user.email.toLowerCase() !== pending.currentEmail.toLowerCase()) {
    await prisma.emailChangeRequest.updateMany({
      where: { id: pending.id, consumedAt: null },
      data: { consumedAt: new Date() },
    });
    throw ApiError.conflict('Your email changed in another session. Please start again.');
  }
  await assertEmailAvailable(pending.newEmail, user.id);

  try {
    const updated = await prisma.$transaction(async (tx) => {
      // Single-use: only one concurrent verification can claim the request.
      const consumed = await tx.emailChangeRequest.updateMany({
        where: {
          id: pending.id,
          consumedAt: null,
          currentVerifiedAt: { not: null },
          newExpiresAt: { gt: new Date() },
        },
        data: { consumedAt: new Date() },
      });
      if (consumed.count !== 1) {
        throw ApiError.conflict('This request has already been completed. Please start again.');
      }
      return tx.user.update({
        where: { id: user.id },
        data: { email: pending.newEmail },
        select: userAuthSelect,
      });
    });

    return {
      completed: true,
      step: 'DONE',
      newEmail: pending.newEmail,
      expiresInSeconds: 0,
      resendAfterSeconds: 0,
      user: toAuthUser(updated),
    };
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      throw ApiError.conflict('An account with this email already exists');
    }
    throw error;
  }
}

/** Send a fresh code for the open step, subject to the resend cooldown. */
export async function resendEmailChangeOtp(params: {
  userId: string;
  step: EmailChangeStep;
}): Promise<EmailChangeDispatch> {
  const pending = await prisma.emailChangeRequest.findFirst({
    where: { userId: params.userId, consumedAt: null },
    orderBy: { createdAt: 'desc' },
  });
  if (!pending) {
    throw ApiError.badRequest('No email change is in progress. Please start again.');
  }

  const user = await prisma.user.findFirst({
    where: { id: params.userId, status: 'ACTIVE' },
    select: { id: true, name: true, email: true },
  });
  if (!user) {
    throw ApiError.unauthorized('Session is no longer valid');
  }

  const now = new Date();

  if (params.step === 'VERIFY_CURRENT') {
    if (pending.currentVerifiedAt) {
      throw ApiError.badRequest('Your current email is already confirmed. Continue with the new email code.');
    }
    assertWithinCooldown(pending.currentLastSentAt);
    const code = generateOtpCode();
    await sendOtpEmail({
      to: pending.currentEmail,
      name: user.name,
      code,
      target: 'current',
      newEmail: pending.newEmail,
    });
    await prisma.emailChangeRequest.update({
      where: { id: pending.id },
      data: {
        currentCodeHash: hashOtpCode(pending.currentEmail, code),
        currentExpiresAt: new Date(now.getTime() + OTP_TTL_MS),
        currentLastSentAt: now,
        currentAttempts: 0,
      },
    });
    return dispatch(pending.newEmail, 'VERIFY_CURRENT');
  }

  if (!pending.currentVerifiedAt || !pending.newCodeHash) {
    throw ApiError.badRequest('Confirm your current email first.');
  }
  assertWithinCooldown(pending.newLastSentAt);
  const code = generateOtpCode();
  await sendOtpEmail({
    to: pending.newEmail,
    name: user.name,
    code,
    target: 'new',
    newEmail: pending.newEmail,
  });
  await prisma.emailChangeRequest.update({
    where: { id: pending.id },
    data: {
      newCodeHash: hashOtpCode(pending.newEmail, code),
      newExpiresAt: new Date(now.getTime() + OTP_TTL_MS),
      newLastSentAt: now,
      newAttempts: 0,
    },
  });
  return dispatch(pending.newEmail, 'VERIFY_NEW');
}
