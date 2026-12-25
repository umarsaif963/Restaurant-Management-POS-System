import type { Ref } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import type { RecipeProfile } from '@restaurant/shared';
import { STOCK_UNIT_LABELS } from '@/constants/inventory';
import { useCurrency } from '@/hooks/useCurrency';

interface RecipeDetailPanelProps {
  recipe: RecipeProfile;
  canManage: boolean;
  panelRef?: Ref<HTMLElement>;
  onEdit: (recipe: RecipeProfile) => void;
  onDelete: (recipe: RecipeProfile) => void;
}

/**
 * Master-detail pane for the selected recipe: cost summary, ingredient bill
 * and the manager-only actions. Mirrors the recipe list beside it.
 */
export function RecipeDetailPanel({
  recipe,
  canManage,
  panelRef,
  onEdit,
  onDelete,
}: RecipeDetailPanelProps) {
  const { formatMoney } = useCurrency();

  return (
    <aside
      ref={panelRef}
      aria-label={`${recipe.name} details`}
      className="min-w-0 overflow-hidden rounded-2xl border border-slate-200/70 bg-white shadow-card xl:sticky xl:top-6"
    >
      <header className="theme-panel bg-forest-700 px-5 py-4">
        <h2 className="text-lg font-bold leading-snug tracking-tight text-white">{recipe.name}</h2>
        <p className="mt-0.5 text-sm text-forest-200">Menu item: {recipe.menuItemName}</p>
      </header>

      <dl className="grid grid-cols-3 divide-x divide-slate-100 border-b border-slate-100">
        <div className="px-4 py-3.5">
          <dt className="text-xs text-slate-500">Serves</dt>
          <dd className="mt-1 text-base font-bold text-slate-900">{recipe.yield}</dd>
        </div>
        <div className="px-4 py-3.5">
          <dt className="text-xs text-slate-500">Total cost</dt>
          <dd className="mt-1 text-base font-bold text-slate-900">{formatMoney(recipe.totalCost)}</dd>
        </div>
        <div className="px-4 py-3.5">
          <dt className="text-xs text-slate-500">Cost / unit</dt>
          <dd className="mt-1 text-base font-bold text-slate-900">{formatMoney(recipe.costPerUnit)}</dd>
        </div>
      </dl>

      {recipe.hasIngredients ? (
        <table className="w-full text-left text-sm">
          <thead>
            <tr>
              <th
                scope="col"
                className="bg-transparent px-5 py-2.5 font-semibold text-slate-500"
              >
                Ingredient
              </th>
              <th
                scope="col"
                className="w-24 bg-transparent px-2 py-2.5 font-semibold text-slate-500"
              >
                Quantity
              </th>
              <th
                scope="col"
                className="w-20 bg-transparent px-5 py-2.5 text-right font-semibold text-slate-500"
              >
                Cost
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {recipe.ingredients.map((ingredient) => (
              <tr key={ingredient.id}>
                <td className="px-5 py-2.5 text-slate-800">{ingredient.itemName}</td>
                <td className="whitespace-nowrap px-2 py-2.5 text-slate-600">
                  {ingredient.quantity} {STOCK_UNIT_LABELS[ingredient.unit]}
                </td>
                <td className="whitespace-nowrap px-5 py-2.5 text-right text-slate-700">
                  {formatMoney(ingredient.lineCost)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="px-5 py-6 text-center text-sm text-amber-600">
          No ingredients — costs are zero.
        </p>
      )}

      {canManage && (
        <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 px-5 py-3.5">
          <button
            type="button"
            className="btn-secondary !px-3.5 !py-2"
            onClick={() => onDelete(recipe)}
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Delete
          </button>
          <button
            type="button"
            className="btn-secondary !px-3.5 !py-2"
            onClick={() => onEdit(recipe)}
          >
            <Pencil className="h-4 w-4" aria-hidden="true" />
            Edit recipe
          </button>
        </footer>
      )}
    </aside>
  );
}
