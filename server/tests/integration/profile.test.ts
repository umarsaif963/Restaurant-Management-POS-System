import { describe, expect, it } from 'vitest';
import { prisma } from '../../src/config/prisma.js';
import { runWithScope } from '../../src/config/tenant-context.js';
import { updateProfile } from '../../src/services/auth.service.js';
import { createEmployee, createTenant } from '../helpers/factories.js';

describe('self profile update', () => {
  it('updates the signed-in user name, email and phone', async () => {
    const { restaurantId, ownerId } = await createTenant({ ownerEmail: 'owner@profile.test' });

    const updated = await runWithScope({ kind: 'tenant', restaurantId }, () =>
      updateProfile({
        userId: ownerId,
        name: 'Updated Owner',
        email: 'updated@profile.test',
        phone: '+1 555 0100',
      }),
    );

    expect(updated.id).toBe(ownerId);
    expect(updated.name).toBe('Updated Owner');
    expect(updated.email).toBe('updated@profile.test');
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

  it('rejects changing to an email already used by another account', async () => {
    const first = await createTenant({ ownerEmail: 'first@profile.test' });
    const second = await createTenant({ ownerEmail: 'taken@profile.test' });

    await expect(
      runWithScope({ kind: 'tenant', restaurantId: first.restaurantId }, () =>
        updateProfile({ userId: first.ownerId, email: 'taken@profile.test' }),
      ),
    ).rejects.toMatchObject({ statusCode: 409 });

    const stored = await prisma.user.findFirst({ where: { id: first.ownerId } });
    expect(stored?.email).toBe('first@profile.test');

    // The second tenant is untouched.
    const other = await prisma.user.findFirst({ where: { id: second.ownerId } });
    expect(other?.email).toBe('taken@profile.test');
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
