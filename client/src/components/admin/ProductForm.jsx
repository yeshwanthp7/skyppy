import { useState } from 'react';
import { Button } from '../ui/Button.jsx';
import { Card } from '../ui/Card.jsx';
import { StatusState } from '../ui/StatusState.jsx';

export function ProductForm({ initialProduct = null, onSubmit, onCancel, submitting }) {
  const [form, setForm] = useState({
    name: initialProduct?.name || '',
    description: initialProduct?.description || '',
    category: initialProduct?.category || 'FOOD',
    price: initialProduct?.price !== undefined ? String(initialProduct.price) : '',
    image: initialProduct?.image || '',
    availability: initialProduct?.availability ?? true
  });
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    const priceNum = Number(form.price);
    if (form.name.trim().length < 2) {
      setError('Product name must be at least 2 characters.');
      return;
    }
    if (!form.description.trim()) {
      setError('Product description is required.');
      return;
    }
    if (!Number.isFinite(priceNum) || priceNum <= 0) {
      setError('Price must be greater than zero.');
      return;
    }

    try {
      await onSubmit({
        name: form.name.trim(),
        description: form.description.trim(),
        category: form.category,
        price: priceNum,
        image: form.image.trim(),
        availability: form.availability
      });
    } catch (err) {
      setError(err.message || 'Failed to save product');
    }
  }

  return (
    <Card className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-forest">
          {initialProduct ? 'Edit Product' : 'Add New Product'}
        </h2>
        <Button variant="ghost" size="sm" onClick={onCancel}>
          Cancel
        </Button>
      </div>

      {error ? <StatusState tone="error" title="Validation error" description={error} /> : null}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1">
            <label htmlFor="prod-name" className="text-xs font-medium text-forest">
              Product name *
            </label>
            <input
              id="prod-name"
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
              className="w-full px-3 py-2 text-sm bg-ivory border border-border rounded-xl focus:outline-none focus:border-pine"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="prod-cat" className="text-xs font-medium text-forest">
                Category *
              </label>
              <select
                id="prod-cat"
                value={form.category}
                onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
                className="w-full px-3 py-2 text-sm bg-ivory border border-border rounded-xl focus:outline-none focus:border-pine"
              >
                <option value="FOOD">Food</option>
                <option value="MEDICINE">Medicine</option>
              </select>
            </div>

            <div className="space-y-1">
              <label htmlFor="prod-price" className="text-xs font-medium text-forest">
                Price (USD) *
              </label>
              <input
                id="prod-price"
                type="number"
                step="0.01"
                min="0.01"
                required
                value={form.price}
                onChange={(e) => setForm((p) => ({ ...p, price: e.target.value }))}
                className="w-full px-3 py-2 text-sm bg-ivory border border-border rounded-xl focus:outline-none focus:border-pine"
              />
            </div>
          </div>
        </div>

        <div className="space-y-1">
          <label htmlFor="prod-desc" className="text-xs font-medium text-forest">
            Description *
          </label>
          <textarea
            id="prod-desc"
            rows={2}
            required
            value={form.description}
            onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
            className="w-full px-3 py-2 text-sm bg-ivory border border-border rounded-xl focus:outline-none focus:border-pine"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2 items-end">
          <div className="space-y-1">
            <label htmlFor="prod-img" className="text-xs font-medium text-forest">
              Image URL
            </label>
            <input
              id="prod-img"
              type="url"
              value={form.image}
              onChange={(e) => setForm((p) => ({ ...p, image: e.target.value }))}
              placeholder="https://images.unsplash.com/..."
              className="w-full px-3 py-2 text-sm bg-ivory border border-border rounded-xl focus:outline-none focus:border-pine"
            />
          </div>

          <label className="inline-flex items-center gap-2 text-sm text-forest cursor-pointer pb-2">
            <input
              type="checkbox"
              checked={form.availability}
              onChange={(e) => setForm((p) => ({ ...p, availability: e.target.checked }))}
              className="rounded border-border text-forest focus:ring-pine"
            />
            <span>Available for customer ordering</span>
          </label>
        </div>

        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? 'Saving...' : initialProduct ? 'Save Changes' : 'Create Product'}
          </Button>
        </div>
      </form>
    </Card>
  );
}
