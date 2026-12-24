import { describe, expect, it } from 'vitest';
import { prisma } from '../../src/config/prisma.js';
import { runWithScope } from '../../src/config/tenant-context.js';
import {
  changePassword,
  getAuthUser,
  login,
  updatePreferences,
  updateProfile,
} from '../../src/services/auth.service.js';
import { updatePreferencesSchema } from '../../src/validators/auth.schema.js';
import { createEmployee, createTenant } from '../helpers/factories.js';

describe('self profile update', () => {
  it('updates the signed-in user name and phone and never changes the email', async () => {
    const { restaurantId, ownerId } = await createTenant({ ownerEmail: 'owner@profile.test' });

    const updated = await runWithScope({ kind: 'tenant', restaurantId }, () =>
      updateProfile({
        userId: ownerId,
        name: 'Updated Owner',
        phone: '+1 555 0100',
      }),
    );

    expect(updated.id).toBe(ownerId);
    expect(updated.name).toBe('Updated Owner');
    expect(updated.email).toBe('owner@profile.test');
    expect(updated.phone).toBe('+1 555 0100');
  });

  it('leaves omitted fields untouched and clears phone when null', async () => {
    const { restaurantId, ownerId } = await createTenant({ ownerEmail: 'partial@profile.test' });

    const updated = await runWithScope({ kind: 'tenant', restaurantId }, () =>
      updateProfile({ userId: ownerId, phone: null }),
    );

    expect(updated.name).toBe('Test Kitchen Owner');
    expect(updated.email).toBe('partial@profile.test');
    expect(updated.phone).toBeNull();
  });

  it('ignores an email field passed at runtime to the profile update', async () => {
    const first = await createTenant({ ownerEmail: 'first@profile.test' });
    await createTenant({ ownerEmail: 'taken@profile.test' });

    const updated = await runWithScope({ kind: 'tenant', restaurantId: first.restaurantId }, () =>
      updateProfile({ userId: first.ownerId, email: 'taken@profile.test' } as never),
    );

    expect(updated.email).toBe('first@profile.test');

    const stored = await prisma.user.findFirst({ where: { id: first.ownerId } });
    expect(stored?.email).toBe('first@profile.test');
  });

  it('never updates a user from another restaurant', async () => {
    const first = await createTenant({ ownerEmail: 'tenant-a@profile.test' });
    const second = await createTenant({ ownerEmail: 'tenant-b@profile.test' });

    await expect(
      runWithScope({ kind: 'tenant', restaurantId: first.restaurantId }, () =>
        updateProfile({ userId: second.ownerId, name: 'Hijacked' }),
      ),
    ).rejects.toMatchObject({ statusCode: 401 });

    const stored = await prisma.user.findFirst({ where: { id: second.ownerId } });
    expect(stored?.name).toBe('Test Kitchen Owner');
  });

  it('allows an employee to update their own personal details', async () => {
    const { restaurantId } = await createTenant();
    const employee = await createEmployee(restaurantId, { email: 'staff@profile.test' });

    const updated = await runWithScope({ kind: 'tenant', restaurantId }, () =>
      updateProfile({ userId: employee.id, name: 'Staff Member', phone: '555-1234' }),
    );

    expect(updated.name).toBe('Staff Member');
    expect(updated.phone).toBe('555-1234');
    expect(updated.role).toBe('WAITER');
  });
});

describe('self security and preferences', () => {
  it('stores the appearance preference on the user only', async () => {
    const first = await createTenant({ ownerEmail: 'pref-a@profile.test' });
    const second = await createTenant({ ownerEmail: 'pref-b@profile.test' });

    const updated = await runWithScope({ kind: 'tenant', restaurantId: first.restaurantId }, () =>
      updatePreferences({ userId: first.ownerId, themePreference: 'DARK' }),
    );
    expect(updated.themePreference).toBe('DARK');

    const reloaded = await getAuthUser(first.ownerId);
    expect(reloaded.themePreference).toBe('DARK');

    const other = await getAuthUser(second.ownerId);
    expect(other.themePreference).toBe('SYSTEM');
  });

  it('rejects unknown theme values in the request schema', () => {
    expect(() => updatePreferencesSchema.parse({ themePreference: 'BLUE' })).toThrow();
    expect(() =>
      updatePreferencesSchema.parse({ themePreference: 'DARK', extra: true }),
    ).toThrow();
    expect(updatePreferencesSchema.parse({ themePreference: 'LIGHT' })).toEqual({
      themePreference: 'LIGHT',
    });
  });

  it('changes the password after checking the current one and keeps only the current session', async () => {
    const ownerEmail = 'pw@profile.test';
    const { ownerId } = await createTenant({ ownerEmail });
    await login({ email: ownerEmail, password: 'Owner@12345' });
    const currentSession = await prisma.session.findFirstOrThrow({
      where: { userId: ownerId, revokedAt: null },
      orderBy: { createdAt: 'desc' },
    });
    await login({ email: ownerEmail, password: 'Owner@12345' });
    const otherSession = await prisma.session.findFirstOrThrow({
      where: { userId: ownerId, revokedAt: null, NOT: { id: currentSession.id } },
    });

    await expect(
      changePassword({
        userId: ownerId,
        currentPassword: 'WrongPass123',
        newPassword: 'NewOwner@123',
        keepSessionId: currentSession.id,
      }),
    ).rejects.toMatchObject({ statusCode: 400, message: 'Current password is incorrect' });

    await changePassword({
      userId: ownerId,
      currentPassword: 'Owner@12345',
      newPassword: 'NewOwner@123',
      keepSessionId: currentSession.id,
    });

    await expect(login({ email: ownerEmail, password: 'Owner@12345' })).rejects.toMatchObject({
      statusCode: 401,
    });
    await expect(login({ email: ownerEmail, password: 'NewOwner@123' })).resolves.toMatchObject({
      user: { email: ownerEmail },
    });

    const kept = await prisma.session.findUnique({ where: { id: currentSession.id } });
    const revoked = await prisma.session.findUnique({ where: { id: otherSession.id } });
    expect(kept?.revokedAt).toBeNull();
    expect(revoked?.revokedAt).not.toBeNull();

    const stored = await prisma.user.findUnique({ where: { id: ownerId } });
    expect(stored?.password).not.toBe('NewOwner@123');
    expect(stored?.password).toMatch(/^\$2/);
  });
});
