import type { DesignPreferences } from '@/types/roomwise';

type Budget = Pick<DesignPreferences, 'budget' | 'currency'>;
export default function BudgetFields({ value, onChange }: { value: Budget; onChange: (value: Budget) => void }) {
  return <fieldset className="rounded-xl bg-white/70 border border-black/10 p-3 text-xs">
    <legend className="px-1 font-semibold">Furniture budget</legend>
    <div className="flex items-center gap-2">
      <input aria-label="Furniture budget" type="number" min="1" step="any" placeholder="No limit"
        className="min-w-0 flex-1 rounded-lg border border-black/15 p-2" value={value.budget ?? ''}
        onChange={e => onChange({ ...value, budget: e.target.valueAsNumber > 0 ? e.target.valueAsNumber : undefined })} />
      <select aria-label="Budget currency" value={value.currency ?? 'USD'} onChange={e => onChange({ ...value, currency: e.target.value })}>
        {Array.from(new Set([value.currency ?? 'USD', 'USD', 'PKR', 'NGN', 'EUR', 'GBP', 'INR'])).map(c => <option key={c}>{c}</option>)}
      </select>
      <button type="button" onClick={() => onChange({ ...value, budget: undefined })}>No limit</button>
    </div>
  </fieldset>;
}
