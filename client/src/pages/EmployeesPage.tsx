import { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  KeyRound,
  Pencil,
  Plus,
  RotateCw,
  Search,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import type { EmployeeProfile, ListEmployeesQuery, UserRole, UserStatus } from '@restaurant/shared';
import { RESTAURANT_USER_ROLES, USER_STATUSES } from '@restaurant/shared';
import { PageHeader } from '@/components/ui/PageHeader';
import { Skeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { Spinner } from '@/components/ui/Spinner';
import { StatusDot } from '@/components/ui/StatusDot';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmployeeFormModal } from '@/components/employees/EmployeeFormModal';
import {
  useDeactivateEmployeeMutation,
  useListEmployeesQuery,
  useReactivateEmployeeMutation,
  useResetEmployeePasswordMutation,
} from '@/store/api/employeeApi';
import { useToast } from '@/hooks/useToast';
import { useDebounce } from '@/hooks/useDebounce';
import { ROLE_LABELS, STATUS_BADGE, STATUS_LABELS } from '@/constants/user';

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

function formatLogin(iso: string): { date: string; time: string } {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return { date: iso, time: '' };
  return {
    date: date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }),
    time: date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }),
  };
}

export function EmployeesPage() {
  const toast = useToast();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [role, setRole] = useState<UserRole | ''>('');
  const [status, setStatus] = useState<UserStatus | ''>('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<EmployeeProfile | null>(null);
  const [deactivating, setDeactivating] = useState<EmployeeProfile | null>(null);
  const [reactivating, setReactivating] = useState<EmployeeProfile | null>(null);
  const [resetting, setResetting] = useState<EmployeeProfile | null>(null);

  const debouncedSearch = useDebounce(search, 300);
  const hasFilters = Boolean(debouncedSearch || role || status);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, role, status]);

  const query: ListEmployeesQuery = {
    page,
    limit: PAGE_SIZE,
    search: debouncedSearch || undefined,
    role: role || undefined,
    status: status || undefined,
  };

  const { data, isError, isFetching, refetch } = useListEmployeesQuery(query);
  const [deactivateEmployee, { isLoading: deactivatingBusy }] = useDeactivateEmployeeMutation();
  const [reactivateEmployee, { isLoading: reactivatingBusy }] = useReactivateEmployeeMutation();
  const [resetPassword, { isLoading: resettingBusy }] = useResetEmployeePasswordMutation();

  // If a change leaves the current page past the end of the result set, move
  // back to the last page that still has rows.
  useEffect(() => {
    if (data && data.totalPages > 0 && data.page > data.totalPages) {
      setPage(data.totalPages);
    }
  }, [data]);

  async function handleDeactivate() {
    if (!deactivating) return;
    try {
      await deactivateEmployee(deactivating.id).unwrap();
      toast.success('Employee deactivated', `${deactivating.name} can no longer sign in.`);
      setDeactivating(null);
    } catch {
      toast.error('Could not deactivate employee', 'The operation failed. Please try again.');
    }
  }

  async function handleReactivate() {
    if (!reactivating) return;
    try {
      await reactivateEmployee(reactivating.id).unwrap();
      toast.success('Employee reactivated', `${reactivating.name} can sign in again.`);
      setReactivating(null);
    } catch {
      toast.error('Could not reactivate employee', 'The operation failed. Please try again.');
    }
  }

  async function handleResetPassword() {
    if (!resetting) return;
    try {
      const result = await resetPassword(resetting.id).unwrap();
      toast.success(
        'Temporary password issued',
        `Share it with ${resetting.name}: ${result.temporaryPassword}`,
      );
      setResetting(null);
    } catch {
      toast.error('Could not reset password', 'The operation failed. Please try again.');
    }
  }

  function openCreate() {
    setEditingEmployee(null);
    setModalOpen(true);
  }

  function openEdit(employee: EmployeeProfile) {
    setEditingEmployee(employee);
    setModalOpen(true);
  }

  const items = data?.items ?? [];
  const rangeStart = data && items.length > 0 ? (data.page - 1) * data.limit + 1 : 0;
  const rangeEnd = data && items.length > 0 ? rangeStart + items.length - 1 : 0;
  const pageButtons = data ? paginationItems(data.page, data.totalPages) : [];

  return (
    <div>
      <PageHeader
        title="Employees"
        description="Staff accounts, roles and access control."
        actions={
          <button type="button" className="btn-primary" onClick={openCreate}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add employee
          </button>
        }
      />

      <section className="overflow-hidden rounded-2xl border border-slate-200/70 bg-white shadow-card">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:p-5 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              className="input py-2.5 pl-10"
              placeholder="Search name, email or phone…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              aria-label="Search employees"
            />
          </div>
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <select
              className="input py-2.5 sm:w-48"
              value={role}
              onChange={(event) => setRole(event.target.value as UserRole | '')}
              aria-label="Filter by role"
            >
              <option value="">All roles</option>
              {RESTAURANT_USER_ROLES.map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABELS[r]}
                </option>
              ))}
            </select>
            <select
              className="input py-2.5 sm:w-40"
              value={status}
              onChange={(event) => setStatus(event.target.value as UserStatus | '')}
              aria-label="Filter by status"
            >
              <option value="">All statuses</option>
              {USER_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABELS[s]}
                </option>
              ))}
            </select>
          </div>
        </div>

        {isError ? (
          <div className="flex flex-col items-center gap-3 px-4 py-16 text-center">
            <p className="text-sm text-slate-500">Could not load employees.</p>
            <button type="button" className="btn-secondary" onClick={() => refetch()}>
              <RotateCw className="h-4 w-4" aria-hidden="true" />
              Retry
            </button>
          </div>
        ) : (
          <div className="scroll-x">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead>
                <tr>
                  <th scope="col" className="px-4 py-3.5 font-semibold sm:px-6">
                    Employee
                  </th>
                  <th scope="col" className="w-48 px-4 py-3.5 font-semibold sm:px-6">
                    Role
                  </th>
                  <th scope="col" className="w-28 px-4 py-3.5 font-semibold sm:px-6">
                    Status
                  </th>
                  <th scope="col" className="w-36 px-4 py-3.5 font-semibold sm:px-6">
                    Phone
                  </th>
                  <th scope="col" className="w-36 px-4 py-3.5 font-semibold sm:px-6">
                    Last login
                  </th>
                  <th scope="col" className="w-32 px-4 py-3.5 text-right font-semibold sm:px-6">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {isFetching && !data ? (
                  Array.from({ length: 5 }).map((_, index) => (
                    <tr key={index}>
                      <td className="px-4 py-4 sm:px-6">
                        <Skeleton className="h-4 w-40 max-w-full" />
                        <Skeleton className="mt-2 h-3 w-48 max-w-full" />
                      </td>
                      <td className="px-4 py-4 sm:px-6">
                        <Skeleton className="h-4 w-24" />
                      </td>
                      <td className="px-4 py-4 sm:px-6">
                        <Skeleton className="h-4 w-16" />
                      </td>
                      <td className="px-4 py-4 sm:px-6">
                        <Skeleton className="h-4 w-28" />
                      </td>
                      <td className="px-4 py-4 sm:px-6">
                        <Skeleton className="h-4 w-24" />
                      </td>
                      <td className="px-4 py-4 sm:px-6">
                        <Skeleton className="ml-auto h-4 w-20" />
                      </td>
                    </tr>
                  ))
                ) : items.length > 0 ? (
                  items.map((employee) => {
                    const login = employee.lastLoginAt ? formatLogin(employee.lastLoginAt) : null;
                    return (
                      <tr key={employee.id}>
                        <td className="px-4 py-4 sm:px-6">
                          <p className="font-semibold text-slate-900">{employee.name}</p>
                          <p className="mt-0.5 text-xs text-slate-500">{employee.email}</p>
                        </td>
                        <td className="whitespace-nowrap px-4 py-4 text-slate-700 sm:px-6">
                          {employee.customRoleName ?? ROLE_LABELS[employee.role]}
                        </td>
                        <td className="whitespace-nowrap px-4 py-4 sm:px-6">
                          <span className="inline-flex items-center gap-2 text-slate-700">
                            <StatusDot tone={STATUS_BADGE[employee.status]} size="sm" />
                            {STATUS_LABELS[employee.status]}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-4 text-slate-700 sm:px-6">
                          {employee.phone ?? '—'}
                        </td>
                        <td className="whitespace-nowrap px-4 py-4 sm:px-6">
                          {login ? (
                            <>
                              <p className="text-slate-700">{login.date}</p>
                              {login.time && (
                                <p className="mt-0.5 text-xs text-slate-500">{login.time}</p>
                              )}
                            </>
                          ) : (
                            <span className="text-slate-500">Never</span>
                          )}
                        </td>
                        <td className="px-4 py-4 sm:px-6">
                          <div className="flex justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => openEdit(employee)}
                              className="rounded-md p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                              title="Edit employee"
                              aria-label={`Edit ${employee.name}`}
                            >
                              <Pencil className="h-4 w-4" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setResetting(employee)}
                              className="rounded-md p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                              title="Issue a temporary password"
                              aria-label={`Reset password for ${employee.name}`}
                            >
                              <KeyRound className="h-4 w-4" aria-hidden="true" />
                            </button>
                            {employee.status === 'ACTIVE' ? (
                              <button
                                type="button"
                                onClick={() => setDeactivating(employee)}
                                className="rounded-md p-1.5 text-slate-400 transition hover:bg-red-50 hover:text-red-600"
                                title="Deactivate employee"
                                aria-label={`Deactivate ${employee.name}`}
                              >
                                <Trash2 className="h-4 w-4" aria-hidden="true" />
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setReactivating(employee)}
                                className="rounded-md p-1.5 text-slate-400 transition hover:bg-forest-50 hover:text-forest-600"
                                title="Reactivate employee"
                                aria-label={`Reactivate ${employee.name}`}
                              >
                                <UserCheck className="h-4 w-4" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={6}>
                      <div className="p-4">
                        <EmptyState
                          icon={<Users className="h-6 w-6" />}
                          title="No employees found"
                          description={
                            hasFilters
                              ? 'Try adjusting your search or filters.'
                              : 'Create your first staff account to get started.'
                          }
                          action={
                            !hasFilters ? (
                              <button type="button" className="btn-secondary" onClick={openCreate}>
                                <UserPlus className="h-4 w-4" aria-hidden="true" />
                                Add employee
                              </button>
                            ) : undefined
                          }
                        />
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {isFetching && data && (
          <div className="flex justify-center border-t border-slate-100 py-2.5">
            <Spinner className="h-4 w-4 text-slate-400" />
          </div>
        )}
      </section>

      {data && data.total > 0 && items.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate-500">
            Showing {rangeStart}–{rangeEnd} of {data.total}{' '}
            {data.total === 1 ? 'employee' : 'employees'}
          </p>
          {data.totalPages > 1 && (
            <nav aria-label="Employee pages" className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Previous page"
                onClick={() => setPage(data.page - 1)}
                disabled={data.page <= 1}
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
                    aria-current={item === data.page ? 'page' : undefined}
                    onClick={() => setPage(item)}
                    className={`flex h-9 min-w-9 items-center justify-center rounded-lg border px-2.5 text-sm font-medium shadow-sm transition ${
                      item === data.page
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
                onClick={() => setPage(data.page + 1)}
                disabled={data.page >= data.totalPages}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 shadow-sm transition hover:border-clay-300 hover:text-clay-700 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </nav>
          )}
        </div>
      )}

      <EmployeeFormModal
        open={modalOpen}
        employee={editingEmployee}
        onClose={() => setModalOpen(false)}
      />

      <ConfirmDialog
        open={deactivating !== null}
        title="Deactivate employee"
        message={
          deactivating
            ? `Deactivate ${deactivating.name}? They will be signed out immediately and unable to log in again. This can be reversed by an administrator.`
            : ''
        }
        confirmLabel="Deactivate"
        busy={deactivatingBusy}
        onCancel={() => setDeactivating(null)}
        onConfirm={handleDeactivate}
      />

      <ConfirmDialog
        open={reactivating !== null}
        title="Reactivate employee"
        message={
          reactivating
            ? `Give ${reactivating.name} access to the workspace again?`
            : ''
        }
        confirmLabel="Reactivate"
        busy={reactivatingBusy}
        onCancel={() => setReactivating(null)}
        onConfirm={handleReactivate}
      />

      <ConfirmDialog
        open={resetting !== null}
        title="Issue a temporary password"
        message={
          resetting
            ? `A new temporary password will be generated for ${resetting.name} and every active session of that account will be signed out.`
            : ''
        }
        confirmLabel="Issue password"
        busy={resettingBusy}
        onCancel={() => setResetting(null)}
        onConfirm={handleResetPassword}
      />
    </div>
  );
}
