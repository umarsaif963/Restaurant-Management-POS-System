import {
  DEFAULT_CURRENCY,
  isSupportedCurrency,
  type RegisterRestaurantInput,
  type RegisterRestaurantResponse,
  type SignupOtpDispatch,
  type VerifySignupOtpInput,
} from '@restaurant/shared';
import { prisma } from '../config/prisma.js';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';
import { logger } from '../utils/logger.js';
import { isEmailConfigured, sendEmail } from '../utils/mailer.js';
import { hashPassword } from '../utils/password.js';
import {
  generateOtpCode,
  hashOtpCode,
  isOtpExpired,
  otpCodeMatches,
  OTP_MAX_ATTEMPTS,
  OTP_RESEND_COOLDOWN_MS,
  OTP_TTL_MS,
} from '../utils/otp.js';
import { createRestaurantWithOwner } from './registration.service.js';

/**
 * Email OTP verification for the public sign-up flow.
 *
 * The registration details (with the password already bcrypt-hashed) are
 * staged in `SignupVerification` when the code is sent, so **no `User` and no
 * `Restaurant` row exists until the owner proves control of the email**. The
 * code itself is never stored or logged — only a keyed HMAC is persisted.
 */

const EXPIRES_IN_SECONDS = Math.round(OTP_TTL_MS / 1000);
const RESEND_AFTER_SECONDS = Math.round(OTP_RESEND_COOLDOWN_MS / 1000);

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Safe-to-return dispatch metadata; contains no code or password data. */
function dispatch(email: string): SignupOtpDispatch {
  return {
    email,
    expiresInSeconds: EXPIRES_IN_SECONDS,
    resendAfterSeconds: RESEND_AFTER_SECONDS,
  };
}

/** Same message the old registration endpoint used, so nothing leaks. */
async function assertEmailAvailable(email: string): Promise<void> {
  const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (existing) {
    throw ApiError.conflict('An account with this email already exists');
  }
}

/** Per-address cooldown so one mailbox cannot be spammed with codes. */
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

/**
 * Deliver the code. A failure becomes a 502 the client can retry — never a
 * silently accepted sign-up. Without SMTP configured, development falls back
 * to the shared mailer's console logging; production refuses instead of
 * pretending the email went out (so a code is never logged in production).
 */
async function sendVerificationEmail(params: {
  email: string;
  ownerName: string;
  code: string;
}): Promise<void> {
  if (!isEmailConfigured() && env.NODE_ENV === 'production') {
    throw new ApiError(502, 'Email delivery is not configured on this server. Please contact support.');
  }
  const { subject, text, html } = renderOtpEmail(params);
  try {
    await sendEmail({ to: params.email, subject, text, html });
  } catch (error) {
    // Log the failure only — never the message body, which contains the code.
    logger.error('Signup OTP email delivery failed', error);
    throw new ApiError(502, 'We could not send the verification email. Please try again.');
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

/** Branded OTP email: code, expiry and a short security note. */
function renderOtpEmail(params: {
  email: string;
  ownerName: string;
  code: string;
}): { subject: string; text: string; html: string } {
  const minutes = Math.round(OTP_TTL_MS / 60_000);
  const year = new Date().getFullYear();
  const subject = 'Your Restaurant POS verification code';

  const text = [
    `Hello ${params.ownerName},`,
    '',
    `Your Restaurant POS verification code is: ${params.code}`,
    '',
    `It expires in ${minutes} minutes.`,
    'Enter it on the sign-up page to finish creating your restaurant workspace.',
    '',
    'If you did not request this email, you can safely ignore it.',
    'Never share this code — Restaurant POS staff will never ask for it.',
  ].join('\n');

  const html = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background-color:#f1f5f9;font-family:Arial,Helvetica,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f1f5f9;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background-color:#ffffff;border-radius:12px;border:1px solid #e2e8f0;">
          <tr>
            <td style="background-color:#0f172a;padding:22px 32px;">
              <div style="color:#ffffff;font-size:18px;font-weight:bold;">Restaurant POS</div>
              <div style="color:#94a3b8;font-size:12px;margin-top:4px;">Run your restaurant smarter</div>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;">
              <h1 style="margin:0 0 16px;font-size:20px;color:#0f172a;">Verify your email address</h1>
              <p style="margin:0 0 8px;font-size:15px;color:#334155;">Hello ${escapeHtml(params.ownerName)},</p>
              <p style="margin:0 0 24px;font-size:15px;color:#334155;line-height:1.5;">
                Use the code below to finish creating your restaurant workspace. It expires in
                ${minutes} minutes.
              </p>
              <div style="background-color:#f8fafc;border:1px dashed #94a3b8;border-radius:8px;padding:20px 0;text-align:center;">
                <span style="font-family:'Courier New',Courier,monospace;font-size:34px;font-weight:bold;letter-spacing:10px;color:#0f172a;">${params.code}</span>
              </div>
              <p style="margin:24px 0 0;font-size:13px;color:#64748b;line-height:1.6;">
                If you did not request this email, you can safely ignore it. Never share this code —
                Restaurant POS staff will never ask for it.
              </p>
            </td>
          </tr>
          <tr>
            <td style="background-color:#f8fafc;padding:16px 32px;border-top:1px solid #e2e8f0;">
              <p style="margin:0;font-size:12px;color:#94a3b8;">&copy; ${year} Restaurant POS &middot; Run your restaurant smarter</p>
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

/**
 * Step 1 of sign-up: validate the details are usable and email a fresh code.
 *
 * Nothing about the account exists in the database yet — only a staged,
 * hashed record. Ordering matters: the email is sent *before* the record is
 * written, so a delivery failure leaves no state behind and the user can
 * retry immediately.
 */
export async function requestSignupOtp(input: RegisterRestaurantInput): Promise<SignupOtpDispatch> {
  const email = normalizeEmail(input.email);
  const currency = (input.currency ?? DEFAULT_CURRENCY).trim().toUpperCase();
  if (!isSupportedCurrency(currency)) {
    throw ApiError.badRequest('Select a supported currency code');
  }

  await assertEmailAvailable(email);

  // Housekeeping: codes that already expired can never be used again.
  await prisma.signupVerification.deleteMany({ where: { expiresAt: { lt: new Date() } } });

  const pending = await prisma.signupVerification.findUnique({
    where: { email },
    select: { lastSentAt: true },
  });
  assertWithinCooldown(pending?.lastSentAt ?? null);

  const code = generateOtpCode();
  const passwordHash = await hashPassword(input.password);

  await sendVerificationEmail({ email, ownerName: input.ownerName, code });

  const now = new Date();
  const expiresAt = new Date(now.getTime() + OTP_TTL_MS);
  const staged = {
    codeHash: hashOtpCode(email, code),
    restaurantName: input.restaurantName.trim(),
    ownerName: input.ownerName.trim(),
    phone: input.phone ?? null,
    address: input.address ?? null,
    currency,
    passwordHash,
    attempts: 0,
    expiresAt,
    lastSentAt: now,
    consumedAt: null,
  };

  // One pending signup per email: a retry (or a second tab) replaces the
  // previous code instead of stacking rows.
  await prisma.signupVerification.upsert({
    where: { email },
    create: { email, ...staged },
    update: staged,
  });

  return dispatch(email);
}

/**
 * Issue a fresh code for an existing pending sign-up (rate limited + per
 * address cooldown). An expired code is refreshed here rather than forcing
 * the owner to re-type their details.
 */
export async function resendSignupOtp(rawEmail: string): Promise<SignupOtpDispatch> {
  const email = normalizeEmail(rawEmail);

  await assertEmailAvailable(email);

  const pending = await prisma.signupVerification.findUnique({
    where: { email },
    select: { id: true, ownerName: true, lastSentAt: true, consumedAt: true },
  });
  if (!pending || pending.consumedAt) {
    throw ApiError.badRequest(
      'This verification session is no longer available. Please start the sign-up again.',
    );
  }
  assertWithinCooldown(pending.lastSentAt);

  const code = generateOtpCode();
  await sendVerificationEmail({ email, ownerName: pending.ownerName, code });

  const now = new Date();
  await prisma.signupVerification.update({
    where: { id: pending.id },
    data: {
      codeHash: hashOtpCode(email, code),
      attempts: 0,
      expiresAt: new Date(now.getTime() + OTP_TTL_MS),
      lastSentAt: now,
      consumedAt: null,
    },
  });

  return dispatch(email);
}

/**
 * Step 2 of sign-up: check the code and, only then, create the restaurant and
 * its owner. The staged record is consumed atomically first, so concurrent
 * submissions of the same code can produce at most one account.
 */
export async function verifySignupOtp(
  input: VerifySignupOtpInput,
): Promise<RegisterRestaurantResponse> {
  const email = normalizeEmail(input.email);
  const code = input.code.trim();

  const pending = await prisma.signupVerification.findUnique({ where: { email } });
  if (!pending || pending.consumedAt) {
    throw ApiError.badRequest('This code is no longer valid. Please request a new one.');
  }
  if (isOtpExpired(pending.expiresAt)) {
    throw ApiError.badRequest('Your code has expired. Please request a new one.');
  }
  if (pending.attempts >= OTP_MAX_ATTEMPTS) {
    throw ApiError.badRequest('Too many incorrect attempts. Please request a new code.');
  }

  if (!otpCodeMatches(email, code, pending.codeHash)) {
    const bumped = await prisma.signupVerification.updateMany({
      where: { id: pending.id, attempts: { lt: OTP_MAX_ATTEMPTS } },
      data: { attempts: { increment: 1 } },
    });
    if (bumped.count === 0) {
      throw ApiError.badRequest('Too many incorrect attempts. Please request a new code.');
    }
    const attemptsLeft = OTP_MAX_ATTEMPTS - (pending.attempts + 1);
    throw ApiError.badRequest(
      attemptsLeft > 0
        ? `Incorrect code. ${attemptsLeft} attempt${attemptsLeft === 1 ? '' : 's'} remaining.`
        : 'Too many incorrect attempts. Please request a new code.',
    );
  }

  // Single-use: exactly one concurrent verification can claim the record.
  const consumedAt = new Date();
  const consumed = await prisma.signupVerification.updateMany({
    where: { id: pending.id, consumedAt: null, expiresAt: { gt: new Date() } },
    data: { consumedAt },
  });
  if (consumed.count !== 1) {
    const current = await prisma.signupVerification.findUnique({
      where: { id: pending.id },
      select: { consumedAt: true },
    });
    if (current?.consumedAt) {
      throw ApiError.conflict('This code has already been used. Please request a new one.');
    }
    throw ApiError.badRequest('Your code has expired. Please request a new one.');
  }

  try {
    return await createRestaurantWithOwner({
      restaurantName: pending.restaurantName,
      ownerName: pending.ownerName,
      email: pending.email,
      phone: pending.phone,
      address: pending.address,
      currency: pending.currency,
      passwordHash: pending.passwordHash,
    });
  } catch (error) {
    // The code is only spent on success: a transient failure here would
    // otherwise strand the owner with a dead code and no account.
    await prisma.signupVerification
      .updateMany({ where: { id: pending.id, consumedAt }, data: { consumedAt: null } })
      .catch(() => undefined);
    throw error;
  }
}
