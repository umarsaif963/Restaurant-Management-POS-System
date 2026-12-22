import type { AuthUser } from '@restaurant/shared';
import { prisma } from '../config/prisma.js';
import { ApiError } from '../utils/ApiError.js';
import { assertAvatarBuffer, deleteAvatarFile, saveAvatar } from '../utils/uploads.js';
import { toAuthUser, userAuthSelect } from './user.mapper.js';

/**
 * Stores an uploaded profile picture for the signed-in user and returns the
 * updated user. The old local file is removed after the new one is saved.
 */
export async function updateAvatar(params: {
  userId: string;
  buffer: unknown;
}): Promise<AuthUser> {
  const type = assertAvatarBuffer(params.buffer);

  const current = await prisma.user.findFirst({
    where: { id: params.userId, status: 'ACTIVE' },
    select: { id: true, avatarUrl: true },
  });
  if (!current) {
    throw ApiError.unauthorized('Session is no longer valid');
  }

  const avatarUrl = await saveAvatar(params.buffer as Buffer, type);
  try {
    const updated = await prisma.user.update({
      where: { id: params.userId },
      data: { avatarUrl },
      select: userAuthSelect,
    });
    if (current.avatarUrl && current.avatarUrl !== avatarUrl) {
      await deleteAvatarFile(current.avatarUrl);
    }
    return toAuthUser(updated);
  } catch (error) {
    // Do not leave an orphan file behind if the database write fails.
    await deleteAvatarFile(avatarUrl);
    throw error;
  }
}
