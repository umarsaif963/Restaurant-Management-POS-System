import { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Pencil,
  Plus,
  RotateCw,
  Trash2,
  UtensilsCrossed,
} from 'lucide-react';
import type { ListMenuItemsQuery, MenuCategoryProfile, MenuItemProfile, UserRole } from '@restaurant/shared';
import { PageHeader } from '@/components/ui/PageHeader';
import { Skeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { Spinner } from '@/components/ui/Spinner';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { CategoryFormModal } from '@/components/menu/CategoryFormModal';
import { ItemFormModal } from '@/components/menu/ItemFormModal';
import {
  useDeleteCategoryMutation,
  useDeleteItemMutation,
  useListCategoriesQuery,
  useListItemsQuery,
} from '@/store/api/menuApi';
import { useAppSelector } from '@/store/hooks';
import { useToast } from '@/hooks/useToast';
import { useDebounce } from '@/hooks/useDebounce';
import { useCurrency } from '@/hooks/useCurrency';
import { MENU_ITEM_STATUS_LABELS } from '@/constants/menu';

const PAGE_SIZE = 20;
const MANAGER_ROLES: readonly UserRole[] = ['ADMIN', 'MANAGER'];

const TH_BASE =
  '!border-b !border-forest-900/[0.06] !px-4 !py-3.5 !text-xs !font-semibold !normal-case !tracking-normal sm:!px-6';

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

function formatPriceValue(value: string): string {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return value;
  const fraction = value.includes('.') ? value.split('.')[1].replace(/0+$/, '') : '';
  const fractionDigits = Math.min(fraction.length, 3);
  return new Intl.NumberFormat(undefined, {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: Math.max(fractionDigits, 2),
  }).format(amount);
}

export function MenuPage() {
  const toast = useToast();
  const { currency } = useCurrency();
  const currentUser = useAppSelector((state) => state.auth.user);
  const canManage = currentUser ? MANAGER_ROLES.includes(currentUser.role) : false;

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState<string>('');

  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<MenuCategoryProfile | null>(null);
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MenuItemProfile | null>(null);
  const [categoryToDelete, setCategoryToDelete] = useState<MenuCategoryProfile | null>(null);
  const [itemToDelete, setItemToDelete] = useState<MenuItemProfile | null>(null);

  const debouncedSearch = useDebounce(search, 300);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, categoryId]);

  const query: ListMenuItemsQuery = {
    page,
    limit: PAGE_SIZE,
    search: debouncedSearch || undefined,
    categoryId: categoryId || undefined,
  };

  const { data: categories, isError: categoriesError, refetch: refetchCategories } = useListCategoriesQuery();
  const { data: items, isError: itemsError, isFetching, refetch: refetchItems } = useListItemsQuery(query);
  const [deleteCategory, { isLoading: deletingCategory }] = useDeleteCategoryMutation();
  const [deleteItem, { isLoading: deletingItem }] = useDeleteItemMutation();

  // If a change leaves the current page past the end of the result set, move
  // back to the last page that still has rows.
  useEffect(() => {
    if (items && items.totalPages > 0 && items.page > items.totalPages) {
      setPage(items.totalPages);
    }
  }, [items]);

  async function handleDeleteCategory() {
    if (!categoryToDelete) return;
    try {
      await deleteCategory(categoryToDelete.id).unwrap();
      toast.success('Category deleted', `${categoryToDelete.name} has been removed.`);
      if (categoryId === categoryToDelete.id) setCategoryId('');
      setCategoryToDelete(null);
    } catch {
      toast.error('Could not delete category', 'Move its items elsewhere or delete them first.');
    }
  }

  async function handleDeleteItem() {
    if (!itemToDelete) return;
    try {
      await deleteItem(itemToDelete.id).unwrap();
      toast.success('Item deleted', `${itemToDelete.name} was removed from the menu.`);
      setItemToDelete(null);
    } catch {
      toast.error('Could not delete item', 'Deactivate it instead if it has order history.');
    }
  }

  const openCreateCategory = () => {
    setEditingCategory(null);
    setCategoryModalOpen(true);
  };

  const openEditCategory = (category: MenuCategoryProfile) => {
    setEditingCategory(category);
    setCategoryModalOpen(true);
  };

  const openCreateItem = () => {
    setEditingItem(null);
    setItemModalOpen(true);
  };

  const openEditItem = (item: MenuItemProfile) => {
    setEditingItem(item);
    setItemModalOpen(true);
  };

  const error = categoriesError || itemsError;

  const selectedCategory = (categories ?? []).find((category) => category.id === categoryId);
  const totalItemCount = categories
    ? categories.reduce((sum, category) => sum + category.itemCount, 0)
    : (items?.total ?? 0);
  const itemsHeading = selectedCategory ? selectedCategory.name : 'All items';

  const rows = items?.items ?? [];
  const rangeStart = items && rows.length > 0 ? (items.page - 1) * items.limit + 1 : 0;
  const rangeEnd = items && rows.length > 0 ? rangeStart + rows.length - 1 : 0;
  const pageButtons = items ? paginationItems(items.page, items.totalPages) : [];

  const badgeClass = (active: boolean) =>
    `inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold tabular-nums transition ${
      active ? 'bg-forest-800 text-cream' : 'bg-forest-900/[0.07] text-forest-900/65'
    }`;

  return (
    <div>
      <PageHeader
        title="Menu"
        description="Categories, items, variations and add-ons."
        actions={
          canManage && (
            <>
              <button type="button" className="btn-secondary" onClick={openCreateCategory}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add category
              </button>
              <button type="button" className="btn-primary" onClick={openCreateItem}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add item
              </button>
            </>
          )
        }
      />

      {error ? (
        <div className="flex flex-col items-center gap-3 py-16 text-center">
          <p className="text-sm text-slate-500">Could not load the menu.</p>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => {
              refetchCategories();
              refetchItems();
            }}
          >
            <RotateCw className="h-4 w-4" aria-hidden="true" />
            Retry
          </button>
        </div>
      ) : (
        <>
          <nav aria-label="Menu categories" className="mb-5 border-b border-forest-900/10">
            <div className="flex items-center gap-6 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:gap-8">
              <div className="relative shrink-0 pb-3">
                <button
                  type="button"
                  aria-pressed={categoryId === ''}
                  onClick={() => setCategoryId('')}
                  className={`flex items-center gap-2 whitespace-nowrap text-sm transition ${
                    categoryId === ''
                      ? 'font-semibold text-forest-950'
                      : 'font-medium text-forest-900/65 hover:text-forest-950'
                  }`}
                >
                  <span>All</span>
                  <span className={badgeClass(categoryId === '')}>{totalItemCount}</span>
                </button>
                {categoryId === '' && (
                  <span
                    className="absolute inset-x-0 bottom-0 h-[3px] rounded-full bg-clay-500"
                    aria-hidden="true"
                  />
                )}
              </div>
              {(categories ?? []).map((category) => {
                const active = categoryId === category.id;
                return (
                  <div key={category.id} className="relative flex shrink-0 items-center gap-1.5 pb-3">
                    <button
                      type="button"
                      aria-pressed={active}
                      onClick={() => setCategoryId(category.id)}
                      className={`flex items-center gap-2 whitespace-nowrap text-sm transition ${
                        active
                          ? 'font-semibold text-forest-950'
                          : 'font-medium text-forest-900/65 hover:text-forest-950'
                      }`}
                    >
                      <span>{category.name}</span>
                      <span className={badgeClass(active)}>{category.itemCount}</span>
                    </button>
                    {active && canManage && (
                      <span className="flex items-center">
                        <button
                          type="button"
                          onClick={() => openEditCategory(category)}
                          className="rounded-md p-1 text-forest-900/45 transition hover:bg-forest-50 hover:text-forest-800"
                          title="Edit category"
                          aria-label={`Edit category ${category.name}`}
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setCategoryToDelete(category)}
                          className="rounded-md p-1 text-forest-900/45 transition hover:bg-red-50 hover:text-red-600"
                          title="Delete category"
                          aria-label={`Delete category ${category.name}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </span>
                    )}
                    {active && (
                      <span
                        className="absolute inset-x-0 bottom-0 h-[3px] rounded-full bg-clay-500"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </nav>

          <section className="overflow-hidden rounded-2xl border border-forest-900/10 bg-cream shadow-card">
            <div className="flex flex-col gap-3 border-b border-forest-900/[0.08] px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-5">
              <h2 className="text-xl font-bold tracking-tight text-forest-950">{itemsHeading}</h2>
              <div className="w-full sm:w-[300px] sm:shrink-0">
                <input
                  type="search"
                  className="h-[46px] w-full rounded-xl border border-forest-900/10 bg-paper px-4 text-sm text-forest-950 outline-none transition placeholder:text-slate-400 hover:border-forest-900/20 focus:border-clay-500 focus:bg-cream focus:ring-2 focus:ring-clay-500/20"
                  placeholder="Search name or SKU…"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  aria-label="Search menu items"
                />
              </div>
            </div>

            <div className="scroll-x">
              <table className="w-full min-w-[880px] text-left text-sm">
                <thead>
                  <tr>
                    <th scope="col" className={TH_BASE}>
                      Item
                    </th>
                    <th scope="col" className={`${TH_BASE} w-[130px]`}>
                      Price ({currency})
                    </th>
                    <th scope="col" className={`${TH_BASE} w-[80px]`}>
                      Tax
                    </th>
                    <th scope="col" className={`${TH_BASE} w-[90px]`}>
                      Prep
                    </th>
                    <th scope="col" className={`${TH_BASE} w-[110px]`}>
                      Variations
                    </th>
                    <th scope="col" className={`${TH_BASE} w-[96px]`}>
                      Add-ons
                    </th>
                    <th scope="col" className={`${TH_BASE} w-[120px]`}>
                      Status
                    </th>
                    <th scope="col" className={`${TH_BASE} w-[110px] text-right`}>
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-forest-900/[0.08]">
                  {isFetching && !items ? (
                    Array.from({ length: PAGE_SIZE }).map((_, index) => (
                      <tr key={index}>
                        <td className="min-w-[220px] px-4 py-4 sm:px-6">
                          <Skeleton className="h-4 w-40 max-w-full" />
                          <Skeleton className="mt-2 h-3 w-24 max-w-full" />
                        </td>
                        <td className="px-4 py-4 sm:px-6">
                          <Skeleton className="h-4 w-14" />
                        </td>
                        <td className="px-4 py-4 sm:px-6">
                          <Skeleton className="h-4 w-10" />
                        </td>
                        <td className="px-4 py-4 sm:px-6">
                          <Skeleton className="h-4 w-14" />
                        </td>
                        <td className="px-4 py-4 sm:px-6">
                          <Skeleton className="h-4 w-6" />
                        </td>
                        <td className="px-4 py-4 sm:px-6">
                          <Skeleton className="h-4 w-6" />
                        </td>
                        <td className="px-4 py-4 sm:px-6">
                          <Skeleton className="h-4 w-16" />
                        </td>
                        <td className="px-4 py-4 sm:px-6">
                          <Skeleton className="ml-auto h-4 w-14" />
                        </td>
                      </tr>
                    ))
                  ) : rows.length > 0 ? (
                    rows.map((item) => (
                      <tr key={item.id}>
                        <td className="min-w-[220px] px-4 py-4 align-middle sm:px-6">
                          <p className="text-[15px] font-bold leading-snug tracking-tight text-forest-950">
                            {item.name}
                          </p>
                          <p className="mt-1 text-[13px] leading-5 text-forest-900/55">
                            {item.categoryName}
                            {item.sku && `, ${item.sku}`}
                          </p>
                        </td>
                        <td className="whitespace-nowrap px-4 py-4 align-middle sm:px-6">
                          <span className="text-[15px] font-bold tabular-nums text-forest-950">
                            {formatPriceValue(item.price)}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-4 align-middle text-forest-900/75 sm:px-6">
                          {item.taxRate}%
                        </td>
                        <td className="whitespace-nowrap px-4 py-4 align-middle text-forest-900/75 sm:px-6">
                          {item.preparationTime ? `${item.preparationTime} min` : '—'}
                        </td>
                        <td className="whitespace-nowrap px-4 py-4 align-middle tabular-nums text-forest-900/75 sm:px-6">
                          {item.variations.length}
                        </td>
                        <td className="whitespace-nowrap px-4 py-4 align-middle tabular-nums text-forest-900/75 sm:px-6">
                          {item.addOns.length}
                        </td>
                        <td className="whitespace-nowrap px-4 py-4 align-middle sm:px-6">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-sm font-medium text-forest-900/75">
                              <span
                                className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                                  item.status === 'ACTIVE' ? 'bg-forest-600' : 'bg-red-500'
                                }`}
                                aria-hidden="true"
                              />
                              {MENU_ITEM_STATUS_LABELS[item.status]}
                            </span>
                            {!item.available && item.status === 'ACTIVE' && (
                              <span className="text-xs text-amber-600" title="Hidden from ordering">
                                hidden
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-4 align-middle sm:px-6">
                          {canManage && (
                            <div className="flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => openEditItem(item)}
                                className="rounded-lg p-1.5 text-forest-900/40 transition hover:bg-forest-50 hover:text-forest-800"
                                title="Edit item"
                                aria-label={`Edit ${item.name}`}
                              >
                                <Pencil className="h-4 w-4" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setItemToDelete(item)}
                                className="rounded-lg p-1.5 text-forest-900/40 transition hover:bg-red-50 hover:text-red-600"
                                title="Delete item"
                                aria-label={`Delete ${item.name}`}
                              >
                                <Trash2 className="h-4 w-4" aria-hidden="true" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={8}>
                        <div className="p-4 sm:p-5">
                          <EmptyState
                            icon={<UtensilsCrossed className="h-6 w-6" />}
                            title={
                              debouncedSearch
                                ? 'No items found'
                                : categoryId
                                  ? 'This category is empty'
                                  : 'No items yet'
                            }
                            description={
                              debouncedSearch
                                ? 'Try adjusting your search.'
                                : 'Add an item to start building your menu.'
                            }
                          />
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {isFetching && items && (
              <div className="flex justify-center border-t border-forest-900/[0.08] py-2.5">
                <Spinner className="h-4 w-4 text-forest-900/40" />
              </div>
            )}
          </section>

          {items && items.total > 0 && rows.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-slate-500">
                Showing {rangeStart}–{rangeEnd} of {items.total}{' '}
                {items.total === 1 ? 'item' : 'items'}
              </p>
              {items.totalPages > 1 && (
                <nav aria-label="Menu pages" className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="Previous page"
                    onClick={() => setPage(items.page - 1)}
                    disabled={items.page <= 1}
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
                        aria-current={item === items.page ? 'page' : undefined}
                        onClick={() => setPage(item)}
                        className={`flex h-9 min-w-9 items-center justify-center rounded-lg border px-2.5 text-sm font-medium shadow-sm transition ${
                          item === items.page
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
                    onClick={() => setPage(items.page + 1)}
                    disabled={items.page >= items.totalPages}
                    className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 shadow-sm transition hover:border-clay-300 hover:text-clay-700 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </nav>
              )}
            </div>
          )}
        </>
      )}

      <CategoryFormModal
        open={categoryModalOpen}
        category={editingCategory}
        onClose={() => setCategoryModalOpen(false)}
      />

      <ItemFormModal
        open={itemModalOpen}
        item={editingItem}
        categories={categories ?? []}
        onClose={() => setItemModalOpen(false)}
      />

      <ConfirmDialog
        open={categoryToDelete !== null}
        title="Delete category"
        message={
          categoryToDelete
            ? `Delete "${categoryToDelete.name}"? Categories that still contain items cannot be deleted.`
            : ''
        }
        confirmLabel="Delete"
        busy={deletingCategory}
        onCancel={() => setCategoryToDelete(null)}
        onConfirm={handleDeleteCategory}
      />

      <ConfirmDialog
        open={itemToDelete !== null}
        title="Delete item"
        message={
          itemToDelete
            ? `Delete "${itemToDelete.name}"? It cannot be deleted if it has order history — deactivate it instead.`
            : ''
        }
        confirmLabel="Delete"
        busy={deletingItem}
        onCancel={() => setItemToDelete(null)}
        onConfirm={handleDeleteItem}
      />
    </div>
  );
}
