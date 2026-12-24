import { useEffect, useState } from 'react';
import { Pencil, Plus, RotateCw, Trash2, UtensilsCrossed } from 'lucide-react';
import type { ListMenuItemsQuery, MenuCategoryProfile, MenuItemProfile, UserRole } from '@restaurant/shared';
import { PageHeader } from '@/components/ui/PageHeader';
import { Skeleton } from '@/components/ui/Skeleton';
import { Pagination } from '@/components/ui/Pagination';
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
  '!border-b !border-forest-900/10 !bg-transparent !py-3.5 !px-3 !text-left !text-xs !font-semibold !normal-case !tracking-normal !text-forest-900/55';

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
  const itemsSummary = items
    ? `Showing ${items.items.length} of ${items.total} ${items.total === 1 ? 'item' : 'items'}`
    : 'Loading items…';

  return (
    <div>
      <PageHeader
        title="Menu"
        description="Categories, items, variations and add-ons."
        actions={
          canManage && (
            <div className="flex gap-2">
              <button type="button" className="btn-secondary" onClick={openCreateCategory}>
                <Plus className="h-4 w-4" />
                Add category
              </button>
              <button type="button" className="btn-primary" onClick={openCreateItem}>
                <Plus className="h-4 w-4" />
                Add item
              </button>
            </div>
          )
        }
      />

      {error ? (
        <div className="flex flex-col items-center gap-3 py-16 text-center">
          <p className="text-sm text-slate-500">Could not load the menu.</p>
          <button type="button" className="btn-secondary" onClick={() => { refetchCategories(); refetchItems(); }}>
            <RotateCw className="h-4 w-4" />
            Retry
          </button>
        </div>
      ) : (
        <section className="flex flex-col gap-5 xl:flex-row xl:items-start xl:gap-6">
          <aside
            aria-label="Menu categories"
            className="min-w-0 rounded-2xl border border-forest-900/10 bg-cream p-2 shadow-card xl:w-[240px] xl:shrink-0"
          >
            <div className="flex gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden xl:flex-col xl:overflow-visible">
              <button
                type="button"
                aria-pressed={categoryId === ''}
                onClick={() => setCategoryId('')}
                className={[
                  'flex shrink-0 items-center justify-between gap-3 whitespace-nowrap rounded-xl px-4 py-3 text-left text-[15px] font-semibold transition xl:w-full',
                  categoryId === ''
                    ? 'bg-forest-700 text-white shadow-sm'
                    : 'text-forest-900 hover:bg-forest-50',
                ].join(' ')}
              >
                <span className="truncate">All</span>
                <span
                  className={`text-sm font-bold tabular-nums ${
                    categoryId === '' ? 'text-white/90' : 'text-forest-900'
                  }`}
                >
                  {totalItemCount}
                </span>
              </button>
              {(categories ?? []).map((category) => {
                const active = categoryId === category.id;
                return (
                  <div key={category.id} className="group relative shrink-0 xl:w-full">
                    <button
                      type="button"
                      aria-pressed={active}
                      onClick={() => setCategoryId(category.id)}
                      className={[
                        'flex w-full items-center justify-between gap-3 whitespace-nowrap rounded-xl px-4 py-3 text-left text-[15px] font-semibold transition',
                        canManage ? 'pr-16 xl:pr-4' : '',
                        active
                          ? 'bg-forest-700 text-white shadow-sm'
                          : 'text-forest-900 hover:bg-forest-50',
                      ].join(' ')}
                    >
                      <span className="truncate">{category.name}</span>
                      <span
                        className={`text-sm font-bold tabular-nums transition-opacity xl:group-hover:opacity-0 xl:group-focus-within:opacity-0 ${
                          active ? 'text-white/90' : 'text-forest-900'
                        }`}
                      >
                        {category.itemCount}
                      </span>
                    </button>
                    {canManage && (
                      <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-0.5 transition-opacity xl:opacity-0 xl:group-hover:opacity-100 xl:group-focus-within:opacity-100">
                        <button
                          type="button"
                          onClick={() => openEditCategory(category)}
                          className={`rounded-lg p-1.5 transition ${
                            active
                              ? 'text-white/75 hover:bg-white/15 hover:text-white'
                              : 'text-forest-900/40 hover:bg-forest-100 hover:text-forest-800'
                          }`}
                          title="Edit category"
                          aria-label={`Edit category ${category.name}`}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setCategoryToDelete(category)}
                          className={`rounded-lg p-1.5 transition ${
                            active
                              ? 'text-white/75 hover:bg-white/15 hover:text-white'
                              : 'text-forest-900/40 hover:bg-red-50 hover:text-red-600'
                          }`}
                          title="Delete category"
                          aria-label={`Delete category ${category.name}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </aside>

          <div className="min-w-0 flex-1 overflow-hidden rounded-2xl border border-forest-900/10 bg-cream shadow-card">
            <div className="flex flex-col gap-3 border-b border-forest-900/10 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-5">
              <div className="min-w-0">
                <h2 className="text-xl font-bold tracking-tight text-forest-950">{itemsHeading}</h2>
                <p className="mt-1 text-sm text-forest-900/55">{itemsSummary}</p>
              </div>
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
              <table className="w-full min-w-[760px] table-auto text-left">
                <thead>
                  <tr>
                    <th className={`${TH_BASE} !pl-5 !pr-3`}>Item</th>
                    <th className={`${TH_BASE} w-[92px]`}>Price ({currency})</th>
                    <th className={`${TH_BASE} w-[60px]`}>Tax</th>
                    <th className={`${TH_BASE} w-[82px]`}>Prep</th>
                    <th className={`${TH_BASE} w-[98px]`}>Variations</th>
                    <th className={`${TH_BASE} w-[86px]`}>Add-ons</th>
                    <th className={`${TH_BASE} w-[104px]`}>Status</th>
                    <th className={`${TH_BASE} w-[72px] !pr-5`}>Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-forest-900/[0.08]">
                  {isFetching && !items ? (
                    Array.from({ length: 6 }).map((_, index) => (
                      <tr key={index}>
                        <td className="px-5 py-4" colSpan={8}>
                          <Skeleton className="h-9 w-full" />
                        </td>
                      </tr>
                    ))
                  ) : items && items.items.length > 0 ? (
                    items.items.map((item) => (
                      <tr key={item.id}>
                        <td className="py-4 pl-5 pr-3 align-middle">
                          <p className="text-[15px] font-bold leading-snug tracking-tight text-forest-950">
                            {item.name}
                          </p>
                          <p className="mt-1 text-[13px] leading-5 text-forest-900/55">
                            {item.categoryName}
                            {item.sku && `, ${item.sku}`}
                          </p>
                        </td>
                        <td className="px-3 py-4 align-middle">
                          <span className="text-[15px] font-bold tabular-nums text-forest-950">
                            {formatPriceValue(item.price)}
                          </span>
                        </td>
                        <td className="px-3 py-4 align-middle">
                          <span className="text-sm text-forest-900/75">{item.taxRate}%</span>
                        </td>
                        <td className="px-3 py-4 align-middle">
                          <span className="text-sm text-forest-900/75">
                            {item.preparationTime ? `${item.preparationTime} min` : '—'}
                          </span>
                        </td>
                        <td className="px-3 py-4 align-middle">
                          <span className="text-sm tabular-nums text-forest-900/75">
                            {item.variations.length}
                          </span>
                        </td>
                        <td className="px-3 py-4 align-middle">
                          <span className="text-sm tabular-nums text-forest-900/75">
                            {item.addOns.length}
                          </span>
                        </td>
                        <td className="px-3 py-4 align-middle">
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
                        <td className="py-4 pl-3 pr-5 align-middle">
                          {canManage && (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openEditItem(item)}
                                className="rounded-lg p-1.5 text-forest-900/40 transition hover:bg-forest-50 hover:text-forest-800"
                                title="Edit item"
                                aria-label={`Edit ${item.name}`}
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setItemToDelete(item)}
                                className="rounded-lg p-1.5 text-forest-900/40 transition hover:bg-red-50 hover:text-red-600"
                                title="Delete item"
                                aria-label={`Delete ${item.name}`}
                              >
                                <Trash2 className="h-4 w-4" />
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

            {items && items.total > 0 && (
              <div className="border-t border-forest-900/[0.08] px-5 py-4 sm:px-6">
                <Pagination page={items.page} totalPages={items.totalPages} total={items.total} onPageChange={setPage} />
              </div>
            )}
            {isFetching && items && (
              <div className="flex justify-center border-t border-forest-900/[0.08] py-3">
                <Spinner className="h-4 w-4 text-forest-900/40" />
              </div>
            )}
          </div>
        </section>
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
