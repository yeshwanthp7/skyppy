import { useCallback, useState } from 'react';
import { Edit2, Plus, Search, Trash2 } from 'lucide-react';
import { useAsyncFetch } from '../../hooks/useAsyncFetch.js';
import {
  createAdminProduct,
  deleteAdminProduct,
  updateAdminProduct
} from '../../services/adminService.js';
import { fetchProducts } from '../../services/productService.js';
import { formatCurrency } from '../../utils/format.js';
import { ProductForm } from '../../components/admin/ProductForm.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { StatusState } from '../../components/ui/StatusState.jsx';

export default function AdminProducts() {
  const [category, setCategory] = useState('ALL');
  const [searchDraft, setSearchDraft] = useState('');
  const [search, setSearch] = useState('');
  const [editingProduct, setEditingProduct] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [mutating, setMutating] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const fetcher = useCallback(
    () => fetchProducts({ category: category === 'ALL' ? undefined : category, search }),
    [category, search]
  );
  const { loading, error, data, reload } = useAsyncFetch(fetcher);
  const products = data?.products || [];

  async function handleSaveProduct(payload) {
    setMutating(true);
    setFeedback({ type: '', text: '' });
    try {
      if (editingProduct) {
        await updateAdminProduct(editingProduct._id, payload);
        setFeedback({ type: 'success', text: `Updated "${payload.name}".` });
      } else {
        await createAdminProduct(payload);
        setFeedback({ type: 'success', text: `Created "${payload.name}".` });
      }
      setShowForm(false);
      setEditingProduct(null);
      await reload();
    } finally {
      setMutating(false);
    }
  }

  async function handleToggleAvailability(product) {
    setFeedback({ type: '', text: '' });
    try {
      await updateAdminProduct(product._id, { availability: !product.availability });
      setFeedback({
        type: 'success',
        text: `${product.name} marked as ${!product.availability ? 'available' : 'unavailable'}.`
      });
      await reload();
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Failed to update availability' });
    }
  }

  async function handleDelete(product) {
    setFeedback({ type: '', text: '' });
    try {
      await deleteAdminProduct(product._id);
      setFeedback({ type: 'success', text: `Deleted "${product.name}".` });
      await reload();
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Failed to delete product' });
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-forest">Product Management</h1>
          <p className="text-sm text-ink/70">
            Manage Food and Medicine catalogue items stored in MongoDB Atlas.
          </p>
        </div>
        <Button
          onClick={() => {
            setEditingProduct(null);
            setShowForm(true);
          }}
        >
          <Plus className="w-4 h-4" /> Add Product
        </Button>
      </div>

      {feedback.text ? (
        <StatusState
          tone={feedback.type === 'error' ? 'error' : 'success'}
          title={feedback.type === 'error' ? 'Product error' : 'Catalogue updated'}
          description={feedback.text}
        />
      ) : null}

      {showForm ? (
        <ProductForm
          key={editingProduct?._id || 'new'}
          initialProduct={editingProduct}
          submitting={mutating}
          onSubmit={handleSaveProduct}
          onCancel={() => {
            setShowForm(false);
            setEditingProduct(null);
          }}
        />
      ) : null}

      <Card padding="p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row gap-3 justify-between">
          <div className="flex gap-2">
            {['ALL', 'FOOD', 'MEDICINE'].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                  category === cat
                    ? 'bg-forest text-white'
                    : 'bg-ivory text-ink border border-border hover:bg-sage/60'
                }`}
              >
                {cat === 'ALL' ? 'All Categories' : cat}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              setSearch(searchDraft.trim());
            }}
            className="flex gap-2 flex-1 max-w-sm"
          >
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-ink/50 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                aria-label="Search catalogue products"
                value={searchDraft}
                onChange={(e) => setSearchDraft(e.target.value)}
                placeholder="Search products..."
                className="w-full pl-9 pr-3 py-2 text-sm bg-ivory border border-border rounded-xl focus:outline-none focus:border-pine"
              />
            </div>
            <Button type="submit" variant="secondary" size="sm">
              Search
            </Button>
          </form>
        </div>
      </Card>

      {loading && !data ? (
        <StatusState tone="loading" title="Loading catalogue..." />
      ) : error ? (
        <StatusState tone="error" title="Could not load products" description={error} actionLabel="Retry" onAction={reload} />
      ) : products.length === 0 ? (
        <StatusState tone="empty" title="No products found" />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-border bg-surface shadow-[0_1px_3px_rgba(23,63,53,0.06)]">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-border bg-ivory/70 text-xs uppercase tracking-wider text-ink/65">
                <th className="py-3.5 px-4 font-semibold">Product</th>
                <th className="py-3.5 px-4 font-semibold">Category</th>
                <th className="py-3.5 px-4 font-semibold">Price</th>
                <th className="py-3.5 px-4 font-semibold">Availability</th>
                <th className="py-3.5 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {products.map((product) => (
                <tr key={product._id} className="hover:bg-ivory/50">
                  <td className="py-3.5 px-4 max-w-md">
                    <p className="font-semibold text-forest">{product.name}</p>
                    <p className="text-xs text-ink/65 line-clamp-1">{product.description}</p>
                  </td>
                  <td className="py-3.5 px-4">
                    <Badge variant={product.category === 'MEDICINE' ? 'forest' : 'sage'}>
                      {product.category}
                    </Badge>
                  </td>
                  <td className="py-3.5 px-4 font-semibold text-forest">
                    {formatCurrency(product.price)}
                  </td>
                  <td className="py-3.5 px-4">
                    <button
                      type="button"
                      onClick={() => handleToggleAvailability(product)}
                      className="cursor-pointer"
                    >
                      <Badge variant={product.availability ? 'sage' : 'error'}>
                        {product.availability ? 'Available' : 'Unavailable'}
                      </Badge>
                    </button>
                  </td>
                  <td className="py-3.5 px-4 text-right whitespace-nowrap space-x-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setEditingProduct(product);
                        setShowForm(true);
                      }}
                    >
                      <Edit2 className="w-3.5 h-3.5" /> Edit
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => handleDelete(product)}>
                      <Trash2 className="w-3.5 h-3.5 text-red-700" /> Delete
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
