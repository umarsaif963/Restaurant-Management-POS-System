import { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  RotateCw,
  Search,
  UtensilsCrossed,
} from 'lucide-react';
import type { ListRecipesQuery, MenuItemProfile, RecipeProfile, UserRole } from '@restaurant/shared';
import { PageHeader } from '@/components/ui/PageHeader';
import { Skeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { Spinner } from '@/components/ui/Spinner';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { RecipeFormModal } from '@/components/recipes/RecipeFormModal';
import { RecipeDetailPanel } from '@/components/recipes/RecipeDetailPanel';
import { useDeleteRecipeMutation, useListRecipesQuery } from '@/store/api/recipeApi';
import { useListInventoryItemQuery } from '@/store/api/inventoryApi';
import { useListItemsQuery } from '@/store/api/menuApi';
import { useAppSelector } from '@/store/hooks';
import { useToast } from '@/hooks/useToast';
import { useDebounce } from '@/hooks/useDebounce';
import { useCurrency } from '@/hooks/useCurrency';

const PAGE_SIZE = 20;
const MANAGER_ROLES: readonly UserRole[] = ['ADMIN', 'MANAGER'];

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

export function RecipesPage() {
  const { formatMoney } = useCurrency();
  const toast = useToast();
  const currentUser = useAppSelector((state) => state.auth.user);
  const canManage = currentUser ? MANAGER_ROLES.includes(currentUser.role) : false;

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingRecipe, setEditingRecipe] = useState<RecipeProfile | null>(null);
  const [toDelete, setToDelete] = useState<RecipeProfile | null>(null);
  const detailRef = useRef<HTMLElement | null>(null);

  const debouncedSearch = useDebounce(search, 300);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch]);

  const query: ListRecipesQuery = { page, limit: PAGE_SIZE, search: debouncedSearch || undefined };

  const { data, isError, isFetching, refetch } = useListRecipesQuery(query);
  const { data: inventory } = useListInventoryItemQuery({ limit: 100 });
  const { data: menu } = useListItemsQuery({ limit: 100 });
  const [deleteRecipe, { isLoading: deleting }] = useDeleteRecipeMutation();

  const inventoryItems = inventory?.items ?? [];
  const menuItems = (menu?.items ?? []) as MenuItemProfile[];

  // Keep a valid selection while the list changes (search, paging, deletes).
  useEffect(() => {
    if (!data) return;
    setSelectedId((current) =>
      current && data.items.some((recipe) => recipe.id === current)
        ? current
        : (data.items[0]?.id ?? null),
    );
  }, [data]);

  const selectedRecipe =
    data?.items.find((recipe) => recipe.id === selectedId) ?? data?.items[0] ?? null;

  function selectRecipe(recipeId: string) {
    setSelectedId(recipeId);
    // Below the desktop split view the detail pane sits under the list; bring
    // it into view so the selected recipe's ingredients and actions are seen.
    if (window.matchMedia('(max-width: 1279px)').matches) {
      requestAnimationFrame(() => {
        detailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    }
  }

  function openEdit(recipe: RecipeProfile) {
    setEditingRecipe(recipe);
    setFormOpen(true);
  }

  function openCreate() {
    setEditingRecipe(null);
    setFormOpen(true);
  }

  async function handleDelete() {
    if (!toDelete) return;
    try {
      await deleteRecipe(toDelete.id).unwrap();
      toast.success('Recipe deleted', `${toDelete.name} was removed.`);
      setToDelete(null);
    } catch {
      toast.error('Could not delete recipe', 'The operation failed. Please try again.');
    }
  }

  const pageButtons = data ? paginationItems(data.page, data.totalPages) : [];

  return (
    <div>
      <PageHeader
        title="Recipes"
        description="Ingredient bills and derived dish costs."
        actions={
          canManage && (
            <button type="button" className="btn-primary" onClick={openCreate}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add recipe
            </button>
          )
        }
      />

      <div
        className={`grid items-start gap-6 ${
          selectedRecipe ? 'xl:grid-cols-[minmax(0,1fr)_minmax(0,400px)]' : ''
        }`}
      >
        <section aria-label="Recipe list" className="min-w-0">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              className="input py-2.5 pl-10"
              placeholder="Search recipe or menu item…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              aria-label="Search recipes"
            />
          </div>

          <div className="mt-4 overflow-hidden rounded-2xl border border-slate-200/70 bg-white shadow-card">
            {isError ? (
              <div className="flex flex-col items-center gap-3 py-16 text-center">
                <p className="text-sm text-slate-500">Could not load recipes.</p>
                <button type="button" className="btn-secondary" onClick={() => refetch()}>
                  <RotateCw className="h-4 w-4" aria-hidden="true" />
                  Retry
                </button>
              </div>
            ) : (
              <table className="w-full text-left text-sm">
                <thead>
                  <tr>
                    <th scope="col" className="px-4 py-3 font-semibold sm:px-5">
                      Recipe
                    </th>
                    <th scope="col" className="w-16 px-2 py-3 font-semibold sm:w-24 sm:px-3">
                      Serves
                    </th>
                    <th
                      scope="col"
                      className="w-24 px-3 py-3 text-right font-semibold sm:w-36 sm:px-5"
                    >
                      Total cost
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {isFetching && !data ? (
                    Array.from({ length: 5 }).map((_, index) => (
                      <tr key={index}>
                        <td className="border-l-[3px] border-transparent px-4 py-3.5 sm:px-5">
                          <Skeleton className="h-4 w-40 max-w-full" />
                          <Skeleton className="mt-2 h-3 w-24" />
                        </td>
                        <td className="px-2 py-3.5 sm:px-3">
                          <Skeleton className="h-4 w-8" />
                        </td>
                        <td className="px-3 py-3.5 sm:px-5">
                          <Skeleton className="ml-auto h-4 w-16" />
                        </td>
                      </tr>
                    ))
                  ) : data && data.items.length > 0 ? (
                    data.items.map((recipe) => {
                      const isSelected = selectedRecipe?.id === recipe.id;
                      return (
                        <tr
                          key={recipe.id}
                          onClick={() => selectRecipe(recipe.id)}
                          className={`cursor-pointer ${isSelected ? 'bg-clay-50' : ''}`}
                        >
                          <td
                            className={`px-4 py-3.5 sm:px-5 ${
                              isSelected
                                ? 'border-l-[3px] border-clay-500'
                                : 'border-l-[3px] border-transparent'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={(event) => {
                                event.stopPropagation();
                                selectRecipe(recipe.id);
                              }}
                              aria-current={isSelected ? 'true' : undefined}
                              className="block w-full rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-clay-500/40"
                            >
                              <span className="block font-semibold text-slate-900">
                                {recipe.name}
                              </span>
                              <span
                                className={`mt-0.5 block text-xs ${
                                  recipe.hasIngredients ? 'text-slate-500' : 'text-amber-600'
                                }`}
                              >
                                {recipe.hasIngredients
                                  ? `${recipe.ingredients.length} ${
                                      recipe.ingredients.length === 1 ? 'ingredient' : 'ingredients'
                                    }`
                                  : 'No ingredients — costs are zero.'}
                              </span>
                            </button>
                          </td>
                          <td className="whitespace-nowrap px-2 py-3.5 text-slate-600 sm:px-3">
                            {recipe.yield}
                          </td>
                          <td className="whitespace-nowrap px-3 py-3.5 text-right font-semibold text-slate-900 sm:px-5">
                            {formatMoney(recipe.totalCost)}
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={3}>
                        <div className="p-4">
                          <EmptyState
                            icon={<UtensilsCrossed className="h-6 w-6" />}
                            title={debouncedSearch ? 'No recipes found' : 'No recipes yet'}
                            description={
                              debouncedSearch
                                ? 'Try adjusting your search.'
                                : 'Add ingredient bills for your menu items.'
                            }
                          />
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            )}

            {isFetching && data && (
              <div className="flex justify-center border-t border-slate-100 py-2.5">
                <Spinner className="h-4 w-4 text-slate-400" />
              </div>
            )}
          </div>

          {data && data.totalPages > 1 && (
            <nav aria-label="Recipe pages" className="mt-5 flex items-center justify-center gap-2">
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
              <p className="sr-only" aria-live="polite">
                Page {data.page} of {data.totalPages}, {data.total} results
              </p>
            </nav>
          )}
        </section>

        {selectedRecipe && (
          <RecipeDetailPanel
            recipe={selectedRecipe}
            canManage={canManage}
            panelRef={detailRef}
            onEdit={openEdit}
            onDelete={setToDelete}
          />
        )}
      </div>

      <RecipeFormModal
        open={formOpen}
        recipe={editingRecipe}
        menuItems={menuItems}
        inventoryItems={inventoryItems}
        onClose={() => setFormOpen(false)}
      />

      <ConfirmDialog
        open={toDelete !== null}
        title="Delete recipe"
        message={
          toDelete ? `Delete "${toDelete.name}"? The menu item itself is not affected.` : ''
        }
        confirmLabel="Delete"
        busy={deleting}
        onCancel={() => setToDelete(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
