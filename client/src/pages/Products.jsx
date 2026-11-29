import { useCallback, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search } from 'lucide-react';
import { useAsyncFetch } from '../hooks/useAsyncFetch.js';
import { fetchProducts } from '../services/productService.js';
import { ProductCard } from '../components/products/ProductCard.jsx';
import { ProductSkeleton } from '../components/products/ProductSkeleton.jsx';
import { Button } from '../components/ui/Button.jsx';
import { Card } from '../components/ui/Card.jsx';
import { StatusState } from '../components/ui/StatusState.jsx';

const CATEGORIES = [
  { value: 'ALL', label: 'All Items' },
  { value: 'FOOD', label: 'Food' },
  { value: 'MEDICINE', label: 'Medicine' }
];

export default function Products() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeCategory = searchParams.get('category') || 'ALL';
  const activeSearch = searchParams.get('search') || '';

  const [sortBy, setSortBy] = useState('featured');
  const [onlyAvailable, setOnlyAvailable] = useState(false);

  const fetcher = useCallback(async () => {
    const data = await fetchProducts({
      category: activeCategory === 'ALL' ? undefined : activeCategory,
      availability: onlyAvailable ? true : undefined,
      search: activeSearch
    });
    return data.products || [];
  }, [activeCategory, activeSearch, onlyAvailable]);

  const {
    loading,
    error,
    data: productsData,
    reload: loadProducts
  } = useAsyncFetch(fetcher, { initialData: [] });

  const state = {
    loading,
    error,
    products: productsData || []
  };

  function updateFilters({ category, search }) {
    const next = new URLSearchParams(searchParams);
    if (category !== undefined) {
      if (category === 'ALL') next.delete('category');
      else next.set('category', category);
    }
    if (search !== undefined) {
      if (!search.trim()) next.delete('search');
      else next.set('search', search.trim());
    }
    setSearchParams(next);
  }

  function handleSearchSubmit(e) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    updateFilters({ search: String(formData.get('search') || '') });
  }

  const sortedProducts = useMemo(() => {
    const list = [...state.products];
    if (sortBy === 'price-asc') {
      return list.sort((a, b) => a.price - b.price);
    }
    if (sortBy === 'price-desc') {
      return list.sort((a, b) => b.price - a.price);
    }
    if (sortBy === 'name-asc') {
      return list.sort((a, b) => a.name.localeCompare(b.name));
    }
    return list;
  }, [state.products, sortBy]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
      <div className="space-y-2">
        <h1 className="text-2xl sm:text-3xl font-bold text-forest">Product Catalogue</h1>
        <p className="text-sm sm:text-base text-ink/75">
          Fresh meals and verified pharmacy essentials sourced directly from our catalogue.
        </p>
      </div>

      <Card padding="p-4 sm:p-5" className="space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Product categories">
            {CATEGORIES.map((cat) => {
              const selected = activeCategory === cat.value;
              return (
                <button
                  key={cat.value}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => updateFilters({ category: cat.value })}
                  className={`px-4 py-2 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                    selected
                      ? 'bg-forest text-white'
                      : 'bg-ivory text-ink hover:bg-sage/60 border border-border'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>

          <form onSubmit={handleSearchSubmit} className="flex flex-1 max-w-md gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-ink/50 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                key={activeSearch}
                name="search"
                type="search"
                aria-label="Search products"
                defaultValue={activeSearch}
                placeholder="Search by name or description..."
                className="w-full pl-9 pr-3 py-2 text-sm bg-ivory border border-border rounded-xl focus:outline-none focus:border-pine"
              />
            </div>
            <Button type="submit" variant="secondary" size="sm">
              Search
            </Button>
          </form>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-border text-sm">
          <label className="inline-flex items-center gap-2 cursor-pointer text-ink/80">
            <input
              type="checkbox"
              checked={onlyAvailable}
              onChange={(e) => setOnlyAvailable(e.target.checked)}
              className="rounded border-border text-forest focus:ring-pine"
            />
            <span>Show available items only</span>
          </label>

          <div className="flex items-center gap-2">
            <label htmlFor="sort-products" className="text-ink/70">
              Sort by:
            </label>
            <select
              id="sort-products"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="bg-ivory border border-border rounded-lg px-3 py-1.5 text-sm text-ink focus:outline-none focus:border-pine"
            >
              <option value="featured">Featured</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
              <option value="name-asc">Name: A to Z</option>
            </select>
          </div>
        </div>
      </Card>

      {state.loading ? (
        <ProductSkeleton count={8} />
      ) : state.error ? (
        <StatusState
          tone="error"
          title="Unable to load products"
          description={state.error}
          actionLabel="Retry"
          onAction={loadProducts}
        />
      ) : sortedProducts.length === 0 ? (
        <StatusState
          tone="empty"
          title="No matching products found"
          description="Try clearing your search term or switching category filters."
          actionLabel="Reset Filters"
          onAction={() => {
            setOnlyAvailable(false);
            setSearchParams({});
          }}
        />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {sortedProducts.map((product) => (
            <ProductCard key={product._id} product={product} />
          ))}
        </div>
      )}
    </div>
  );
}
