import { useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Pencil,
  Plus,
  RotateCw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type { RoleProfile } from '@restaurant/shared';
import { PageHeader } from '@/components/ui/PageHeader';
import { Skeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { Spinner } from '@/components/ui/Spinner';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { RoleFormModal } from '@/components/roles/RoleFormModal';
import { useDeleteRoleMutation, useListRolesQuery } from '@/store/api/roleApi';
import { useToast } from '@/hooks/useToast';

const PAGE_SIZE = 5;

function paginationItems(page: number, totalPages: number): Array<number | 'gap'> {
  if (totalPages <= 5) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }
  if (page <= 3) {
    return [1, 2, 3, 4, 'gap', totalPages];
  }
  if (page >= totalPages - 2) {
    return [1, 'gap', totalPages - 3, totalPages - 2, totalPages - 1, totalPages];
  }
  return [1, 'gap', page - 1, page, page + 1, 'gap', totalPages];
}

export function RolesPage() {
  const toast = useToast();
  const { data: roles, isError, isFetching, refetch } = useListRolesQuery();
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<RoleProfile | null>(null);
  const [deletingRole, setDeletingRole] = useState<RoleProfile | null>(null);
  const [page, setPage] = useState(1);
  const [deleteRole, { isLoading: deleting }] = useDeleteRoleMutation();

  const allRoles = roles ?? [];
  const totalRoles = allRoles.length;
  const totalPages = Math.max(1, Math.ceil(totalRoles / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageStart = (currentPage - 1) * PAGE_SIZE;
  const visibleRoles = allRoles.slice(pageStart, pageStart + PAGE_SIZE);
  const rangeStart = totalRoles === 0 ? 0 : pageStart + 1;
  const rangeEnd = Math.min(pageStart + PAGE_SIZE, totalRoles);
  const pageButtons = paginationItems(currentPage, totalPages);

  function openCreate() {
    setEditingRole(null);
    setModalOpen(true);
  }

  function openEdit(role: RoleProfile) {
    setEditingRole(role);
    setModalOpen(true);
  }

  async function handleDelete() {
    if (!deletingRole) return;
    try {
      await deleteRole(deletingRole.id).unwrap();
      toast.success('Role deleted', `${deletingRole.name} has been removed.`);
      setDeletingRole(null);
    } catch {
      toast.error('Could not delete role', 'The operation failed. Please try again.');
    }
  }

  return (
    <div>
      <PageHeader
        title="Roles"
        description="Custom permission sets you can attach to your employees."
        actions={
          <button type="button" className="btn-primary" onClick={openCreate}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            New role
          </button>
        }
      />

      <section className="overflow-hidden rounded-2xl border border-slate-200/70 bg-white shadow-card">
        {isError ? (
          <div className="flex flex-col items-center gap-3 px-4 py-16 text-center">
            <p className="text-sm text-slate-500">Could not load roles.</p>
            <button type="button" className="btn-secondary" onClick={() => refetch()}>
              <RotateCw className="h-4 w-4" aria-hidden="true" />
              Retry
            </button>
          </div>
        ) : isFetching && !roles ? (
          <div className="space-y-2 p-4 sm:p-5">
            {Array.from({ length: 5 }).map((_, index) => (
              <Skeleton key={index} className="h-14 w-full" />
            ))}
          </div>
        ) : allRoles.length > 0 ? (
          <div className="scroll-x">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead>
                <tr>
                  <th scope="col" className="px-4 py-3.5 font-semibold sm:px-6">
                    Role
                  </th>
                  <th scope="col" className="w-32 px-4 py-3.5 font-semibold sm:px-6">
                    Type
                  </th>
                  <th scope="col" className="w-32 px-4 py-3.5 font-semibold sm:px-6">
                    Permissions
                  </th>
                  <th scope="col" className="w-36 px-4 py-3.5 font-semibold sm:px-6">
                    Members
                  </th>
                  <th scope="col" className="w-24 px-4 py-3.5 text-right font-semibold sm:px-6">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleRoles.map((role) => (
                  <tr key={role.id}>
                    <td className="px-4 py-4 sm:px-6">
                      <p className="font-semibold text-slate-900">{role.name}</p>
                      {role.description && (
                        <p className="mt-0.5 text-xs text-slate-500">{role.description}</p>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-4 text-slate-500 sm:px-6">
                      {role.isSystem ? 'Built-in' : 'Custom'}
                    </td>
                    <td className="whitespace-nowrap px-4 py-4 tabular-nums text-slate-700 sm:px-6">
                      {role.permissions.length}
                    </td>
                    <td className="whitespace-nowrap px-4 py-4 text-slate-700 sm:px-6">
                      {role.memberCount} {role.memberCount === 1 ? 'member' : 'members'}
                    </td>
                    <td className="px-4 py-4 sm:px-6">
                      <div className="flex justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(role)}
                          className="rounded-md p-1.5 text-slate-400 transition enabled:hover:bg-slate-100 enabled:hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
                          title="Edit role"
                          aria-label={`Edit ${role.name}`}
                          disabled={role.isSystem}
                        >
                          <Pencil className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingRole(role)}
                          className="rounded-md p-1.5 text-slate-400 transition enabled:hover:bg-red-50 enabled:hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-40"
                          title="Delete role"
                          aria-label={`Delete ${role.name}`}
                          disabled={role.isSystem}
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-4">
            <EmptyState
              icon={<ShieldCheck className="h-6 w-6" />}
              title="No roles yet"
              description="Create a role to give a colleague exactly the access they need."
              action={
                <button type="button" className="btn-secondary" onClick={openCreate}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  New role
                </button>
              }
            />
          </div>
        )}
        {isFetching && roles && (
          <div className="flex justify-center border-t border-slate-100 py-2.5">
            <Spinner className="h-4 w-4 text-slate-400" />
          </div>
        )}
      </section>

      {roles && allRoles.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate-500">
            Showing {rangeStart}–{rangeEnd} of {totalRoles} {totalRoles === 1 ? 'role' : 'roles'}
          </p>
          {totalPages > 1 && (
            <nav aria-label="Role pages" className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Previous page"
                onClick={() => setPage(currentPage - 1)}
                disabled={currentPage <= 1}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 shadow-sm transition hover:border-clay-300 hover:text-clay-700 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              {pageButtons.map((item, index) =>
                item === 'gap' ? (
                  <span
                    key={`gap-${index}`}
                    aria-hidden="true"
                    className="px-1 text-sm text-slate-400"
                  >
                    …
                  </span>
                ) : (
                  <button
                    key={item}
                    type="button"
                    aria-label={`Page ${item}`}
                    aria-current={item === currentPage ? 'page' : undefined}
                    onClick={() => setPage(item)}
                    className={`flex h-9 min-w-9 items-center justify-center rounded-lg border px-2.5 text-sm font-medium shadow-sm transition ${
                      item === currentPage
                        ? 'border-clay-500 bg-clay-500 text-white'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-clay-300 hover:text-clay-700'
                    }`}
                  >
                    {item}
                  </button>
                ),
              )}
              <button
                type="button"
                aria-label="Next page"
                onClick={() => setPage(currentPage + 1)}
                disabled={currentPage >= totalPages}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 shadow-sm transition hover:border-clay-300 hover:text-clay-700 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </nav>
          )}
        </div>
      )}

      <RoleFormModal
        open={modalOpen}
        role={editingRole}
        onClose={() => setModalOpen(false)}
      />

      <ConfirmDialog
        open={deletingRole !== null}
        title="Delete role"
        message={
          deletingRole
            ? `Delete ${deletingRole.name}? Roles that are still assigned to employees cannot be deleted.`
            : ''
        }
        confirmLabel="Delete"
        busy={deleting}
        onCancel={() => setDeletingRole(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
