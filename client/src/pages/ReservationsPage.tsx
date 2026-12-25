import { useEffect, useState } from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Eye,
  Pencil,
  Plus,
  RotateCw,
  Search,
  Trash2,
} from 'lucide-react';
import type {
  ListReservationsQuery,
  ReservationProfile,
  ReservationStatus,
  UserRole,
} from '@restaurant/shared';
import { RESERVATION_STATUSES } from '@restaurant/shared';
import { PageHeader } from '@/components/ui/PageHeader';
import { Skeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { Spinner } from '@/components/ui/Spinner';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { ReservationFormModal } from '@/components/reservations/ReservationFormModal';
import { ReservationDetailModal } from '@/components/reservations/ReservationDetailModal';
import { useDeleteReservationMutation, useListReservationsQuery } from '@/store/api/reservationApi';
import { useListCustomersQuery } from '@/store/api/customerApi';
import { useListTablesQuery } from '@/store/api/tableApi';
import { useAppSelector } from '@/store/hooks';
import { useToast } from '@/hooks/useToast';
import { useDebounce } from '@/hooks/useDebounce';
import { RESERVATION_STATUS_LABELS } from '@/constants/reservations';

const PAGE_SIZE = 4;
const FOH_ROLES: readonly UserRole[] = ['ADMIN', 'MANAGER', 'CASHIER', 'WAITER'];
const MANAGER_ROLES: readonly UserRole[] = ['ADMIN', 'MANAGER'];

const STATUS_DOT: Record<ReservationStatus, string> = {
  PENDING: 'bg-amber-500',
  CONFIRMED: 'bg-sky-500',
  SEATED: 'bg-forest-500',
  COMPLETED: 'bg-slate-400',
  CANCELLED: 'bg-red-500',
};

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

function formatWhen(iso: string): { date: string; time: string } {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return { date: iso, time: '' };
  return {
    date: date.toLocaleDateString('en-GB', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }),
    time: date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }),
  };
}

function dayFromDate(value: string): string | undefined {
  if (!value) return undefined;
  return new Date(`${value}T00:00:00`).toISOString();
}

function dayToDate(value: string): string | undefined {
  if (!value) return undefined;
  return new Date(`${value}T23:59:59.999`).toISOString();
}

export function ReservationsPage() {
  const toast = useToast();
  const currentUser = useAppSelector((state) => state.auth.user);
  const canBook = currentUser ? FOH_ROLES.includes(currentUser.role) : false;
  const canDelete = currentUser ? MANAGER_ROLES.includes(currentUser.role) : false;

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<ReservationStatus | ''>('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ReservationProfile | null>(null);
  const [viewing, setViewing] = useState<ReservationProfile | null>(null);
  const [toDelete, setToDelete] = useState<ReservationProfile | null>(null);

  const debouncedSearch = useDebounce(search, 300);
  const hasFilters = Boolean(debouncedSearch || status || fromDate || toDate);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, status, fromDate, toDate]);

  const query: ListReservationsQuery = {
    page,
    limit: PAGE_SIZE,
    search: debouncedSearch || undefined,
    status: status || undefined,
    from: dayFromDate(fromDate),
    to: dayToDate(toDate),
  };

  const { data, isError, isFetching, refetch } = useListReservationsQuery(query);
  const { data: customers = { items: [], total: 0 } } = useListCustomersQuery({ limit: 100 });
  const { data: tables = [] } = useListTablesQuery();
  const [deleteReservation, { isLoading: deleting }] = useDeleteReservationMutation();

  // If a change leaves the current page past the end of the result set, move
  // back to the last page that still has rows.
  useEffect(() => {
    if (data && data.totalPages > 0 && data.page > data.totalPages) {
      setPage(data.totalPages);
    }
  }, [data]);

  async function handleDelete() {
    if (!toDelete) return;
    try {
      await deleteReservation(toDelete.id).unwrap();
      toast.success('Reservation deleted', `${toDelete.customerName}'s booking was removed.`);
      setToDelete(null);
    } catch (error) {
      toast.error('Could not delete reservation', extractApiErrorField(error));
    }
  }

  function openCreate() {
    setEditing(null);
    setFormOpen(true);
  }

  function openEdit(reservation: ReservationProfile) {
    if (reservation.status !== 'PENDING' && reservation.status !== 'CONFIRMED') return;
    setEditing(reservation);
    setFormOpen(true);
  }

  const items = data?.items ?? [];
  const rangeStart = data && items.length > 0 ? (data.page - 1) * data.limit + 1 : 0;
  const rangeEnd = data && items.length > 0 ? rangeStart + items.length - 1 : 0;
  const pageButtons = data ? paginationItems(data.page, data.totalPages) : [];

  return (
    <div>
      <PageHeader
        title="Reservations"
        description="Upcoming bookings, table holds and guest seating."
        actions={
          canBook && (
            <button type="button" className="btn-primary" onClick={openCreate}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              New reservation
            </button>
          )
        }
      />

      <section className="overflow-hidden rounded-2xl border border-slate-200/70 bg-white shadow-card">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:p-5 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              className="input py-2.5 pl-10"
              placeholder="Search name or phone…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              aria-label="Search reservations"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              className="input w-auto py-2.5"
              value={fromDate}
              onChange={(event) => setFromDate(event.target.value)}
              aria-label="From date"
            />
            <span className="text-xs text-slate-400">to</span>
            <input
              type="date"
              className="input w-auto py-2.5"
              value={toDate}
              onChange={(event) => setToDate(event.target.value)}
              aria-label="To date"
            />
            <select
              className="input w-auto py-2.5 sm:w-40"
              value={status}
              onChange={(event) => setStatus(event.target.value as ReservationStatus | '')}
              aria-label="Filter by status"
            >
              <option value="">All statuses</option>
              {RESERVATION_STATUSES.map((state) => (
                <option key={state} value={state}>
                  {RESERVATION_STATUS_LABELS[state]}
                </option>
              ))}
            </select>
          </div>
        </div>

        {isError ? (
          <div className="flex flex-col items-center gap-3 px-4 py-16 text-center">
            <p className="text-sm text-slate-500">Could not load reservations.</p>
            <button type="button" className="btn-secondary" onClick={() => refetch()}>
              <RotateCw className="h-4 w-4" aria-hidden="true" />
              Retry
            </button>
          </div>
        ) : (
          <div className="scroll-x">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead>
                <tr>
                  <th scope="col" className="px-4 py-3.5 font-semibold sm:px-6">
                    When
                  </th>
                  <th scope="col" className="px-4 py-3.5 font-semibold sm:px-6">
                    Guest
                  </th>
                  <th scope="col" className="w-32 px-4 py-3.5 font-semibold sm:px-6">
                    Table
                  </th>
                  <th scope="col" className="w-32 px-4 py-3.5 font-semibold sm:px-6">
                    Party
                  </th>
                  <th scope="col" className="w-36 px-4 py-3.5 font-semibold sm:px-6">
                    Status
                  </th>
                  <th scope="col" className="w-32 px-4 py-3.5 text-right font-semibold sm:px-6">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {isFetching && !data ? (
                  Array.from({ length: PAGE_SIZE }).map((_, index) => (
                    <tr key={index}>
                      <td className="px-4 py-4 sm:px-6">
                        <Skeleton className="h-4 w-32 max-w-full" />
                        <Skeleton className="mt-2 h-3 w-16 max-w-full" />
                      </td>
                      <td className="px-4 py-4 sm:px-6">
                        <Skeleton className="h-4 w-36 max-w-full" />
                        <Skeleton className="mt-2 h-3 w-24 max-w-full" />
                      </td>
                      <td className="px-4 py-4 sm:px-6">
                        <Skeleton className="h-4 w-16" />
                      </td>
                      <td className="px-4 py-4 sm:px-6">
                        <Skeleton className="h-4 w-14" />
                      </td>
                      <td className="px-4 py-4 sm:px-6">
                        <Skeleton className="h-4 w-20" />
                      </td>
                      <td className="px-4 py-4 sm:px-6">
                        <Skeleton className="ml-auto h-4 w-16" />
                      </td>
                    </tr>
                  ))
                ) : items.length > 0 ? (
                  items.map((reservation) => {
                    const editable = reservation.status === 'PENDING' || reservation.status === 'CONFIRMED';
                    const deletable = reservation.status === 'PENDING' || reservation.status === 'CANCELLED';
                    const when = formatWhen(reservation.date);
                    return (
                      <tr key={reservation.id}>
                        <td className="whitespace-nowrap px-4 py-4 sm:px-6">
                          <p className="font-semibold text-slate-900">{when.date}</p>
                          {when.time && <p className="mt-0.5 text-xs text-slate-500">{when.time}</p>}
                        </td>
                        <td className="whitespace-nowrap px-4 py-4 sm:px-6">
                          <p className="font-semibold text-slate-900">{reservation.customerName}</p>
                          {reservation.phone && (
                            <p className="mt-0.5 text-xs text-slate-500">{reservation.phone}</p>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-4 py-4 text-slate-700 sm:px-6">
                          {reservation.tableNumber ? `Table ${reservation.tableNumber}` : '—'}
                        </td>
                        <td className="whitespace-nowrap px-4 py-4 text-slate-700 sm:px-6">
                          {reservation.guests} {reservation.guests === 1 ? 'guest' : 'guests'}
                        </td>
                        <td className="whitespace-nowrap px-4 py-4 sm:px-6">
                          <span className="inline-flex items-center gap-2 text-slate-700">
                            <span
                              className={`h-2 w-2 shrink-0 rounded-full ${STATUS_DOT[reservation.status]}`}
                              aria-hidden="true"
                            />
                            {RESERVATION_STATUS_LABELS[reservation.status]}
                          </span>
                        </td>
                        <td className="px-4 py-4 sm:px-6">
                          <div className="flex justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => setViewing(reservation)}
                              className="rounded-md p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                              title="View reservation"
                              aria-label={`View ${reservation.customerName}`}
                            >
                              <Eye className="h-4 w-4" aria-hidden="true" />
                            </button>
                            {canBook && editable && (
                              <button
                                type="button"
                                onClick={() => openEdit(reservation)}
                                className="rounded-md p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                                title="Edit reservation"
                                aria-label={`Edit ${reservation.customerName}`}
                              >
                                <Pencil className="h-4 w-4" aria-hidden="true" />
                              </button>
                            )}
                            {canDelete && deletable && (
                              <button
                                type="button"
                                onClick={() => setToDelete(reservation)}
                                className="rounded-md p-1.5 text-slate-400 transition hover:bg-red-50 hover:text-red-600"
                                title="Delete reservation"
                                aria-label={`Delete ${reservation.customerName}`}
                              >
                                <Trash2 className="h-4 w-4" aria-hidden="true" />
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
                          icon={<CalendarDays className="h-6 w-6" />}
                          title={hasFilters ? 'No reservations found' : 'No reservations yet'}
                          description={
                            hasFilters
                              ? 'Try adjusting your search or filters.'
                              : 'Create a booking to hold a table for upcoming guests.'
                          }
                          action={
                            !hasFilters ? (
                              <button type="button" className="btn-secondary" onClick={openCreate}>
                                <Plus className="h-4 w-4" aria-hidden="true" />
                                New reservation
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
            {data.total === 1 ? 'reservation' : 'reservations'}
          </p>
          {data.totalPages > 1 && (
            <nav aria-label="Reservation pages" className="flex items-center gap-2">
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

      <ReservationFormModal
        open={formOpen}
        reservation={editing}
        customers={customers.items}
        tables={tables}
        onClose={() => setFormOpen(false)}
      />
      <ReservationDetailModal open={viewing !== null} reservation={viewing} onClose={() => setViewing(null)} />

      <ConfirmDialog
        open={toDelete !== null}
        title="Delete reservation"
        message={toDelete ? `Delete ${toDelete.customerName}'s booking? Only pending or cancelled reservations can be deleted.` : ''}
        confirmLabel="Delete"
        busy={deleting}
        onCancel={() => setToDelete(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}

function extractApiErrorField(error: unknown): string {
  const anyError = error as { data?: { message?: string } };
  return anyError.data?.message ?? 'Try again.';
}
