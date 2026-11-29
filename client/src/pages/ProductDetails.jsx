import { useCallback, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Check, Minus, Plus, ShoppingBag } from 'lucide-react';
import { useCart } from '../context/CartContext.jsx';
import { useAsyncFetch } from '../hooks/useAsyncFetch.js';
import { fetchProductById } from '../services/productService.js';
import { formatCurrency } from '../utils/format.js';
import { Badge } from '../components/ui/Badge.jsx';
import { Button } from '../components/ui/Button.jsx';
import { Card } from '../components/ui/Card.jsx';
import { StatusState } from '../components/ui/StatusState.jsx';

export default function ProductDetails() {
  const { id } = useParams();
  const { addItem } = useCart();
  const [quantity, setQuantity] = useState(1);
  const [addedFeedback, setAddedFeedback] = useState(false);

  const fetcher = useCallback(async () => {
    const data = await fetchProductById(id);
    return data.product;
  }, [id]);

  const {
    loading,
    error,
    data: product,
    reload: loadProduct
  } = useAsyncFetch(fetcher);

  const state = { loading, error, product };

  function handleAddToCart() {
    if (!state.product || !state.product.availability) return;
    addItem(state.product, quantity);
    setAddedFeedback(true);
    setTimeout(() => setAddedFeedback(false), 2000);
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
      <Link
        to="/products"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-pine hover:text-forest"
      >
        <ArrowLeft className="w-4 h-4" /> Back to catalogue
      </Link>

      {state.loading ? (
        <Card className="animate-pulse grid gap-8 md:grid-cols-2">
          <div className="aspect-[4/3] rounded-2xl bg-sage/40" />
          <div className="space-y-4 py-2">
            <div className="h-5 bg-sage/50 rounded w-24" />
            <div className="h-8 bg-sage/50 rounded w-3/4" />
            <div className="h-4 bg-border rounded w-full" />
            <div className="h-4 bg-border rounded w-5/6" />
          </div>
        </Card>
      ) : state.error ? (
        <StatusState
          tone="error"
          title="Product not available"
          description={state.error}
          actionLabel="Retry"
          onAction={loadProduct}
        />
      ) : state.product ? (
        <Card className="grid gap-8 md:grid-cols-2 items-start">
          <div className="aspect-[4/3] rounded-2xl overflow-hidden bg-sage/30 border border-border">
            {state.product.image ? (
              <img
                src={state.product.image}
                alt={state.product.name}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-forest/60 font-medium">
                {state.product.category}
              </div>
            )}
          </div>

          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={state.product.category === 'MEDICINE' ? 'forest' : 'sage'}>
                {state.product.category === 'MEDICINE' ? 'Medicine' : 'Food'}
              </Badge>
              <Badge variant={state.product.availability ? 'sage' : 'error'}>
                {state.product.availability ? 'Available' : 'Out of stock'}
              </Badge>
            </div>

            <div className="space-y-2">
              <h1 className="text-2xl sm:text-3xl font-bold text-forest">{state.product.name}</h1>
              <p className="text-2xl font-bold text-pine">{formatCurrency(state.product.price)}</p>
            </div>

            <p className="text-sm sm:text-base text-ink/80 leading-relaxed">
              {state.product.description}
            </p>

            {state.product.category === 'MEDICINE' ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 flex gap-2.5 text-xs sm:text-sm text-amber-950">
                <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <p>
                  <strong>Pharmacy Notice:</strong> Prescription-required medicines require
                  prescription verification at handover. Online prescription verification is not
                  enabled in this storefront.
                </p>
              </div>
            ) : null}

            <div className="pt-2 flex flex-wrap items-center gap-4">
              <div className="inline-flex items-center gap-3 rounded-xl border border-border bg-ivory px-3 py-1.5">
                <button
                  type="button"
                  aria-label="Decrease quantity"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="p-1 text-forest hover:bg-surface rounded-lg cursor-pointer"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="text-base font-semibold text-forest min-w-[24px] text-center">
                  {quantity}
                </span>
                <button
                  type="button"
                  aria-label="Increase quantity"
                  onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                  className="p-1 text-forest hover:bg-surface rounded-lg cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              <Button
                size="lg"
                disabled={!state.product.availability}
                onClick={handleAddToCart}
                className="flex-1 min-w-[180px]"
              >
                {addedFeedback ? (
                  <>
                    <Check className="w-4 h-4" /> Added to Cart
                  </>
                ) : (
                  <>
                    <ShoppingBag className="w-4 h-4" />
                    {state.product.availability
                      ? `Add to Cart · ${formatCurrency(state.product.price * quantity)}`
                      : 'Currently Unavailable'}
                  </>
                )}
              </Button>
            </div>

            {addedFeedback ? (
              <div className="pt-1">
                <Link to="/cart" className="text-sm font-semibold text-pine hover:text-forest underline">
                  Go to shopping cart
                </Link>
              </div>
            ) : null}
          </div>
        </Card>
      ) : null}
    </div>
  );
}
