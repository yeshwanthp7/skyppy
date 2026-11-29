import { Link } from 'react-router-dom';
import { ArrowRight, Minus, Plus, ShoppingBag, Trash2 } from 'lucide-react';
import { useCart } from '../context/CartContext.jsx';
import { formatCurrency } from '../utils/format.js';
import { Badge } from '../components/ui/Badge.jsx';
import { Button } from '../components/ui/Button.jsx';
import { Card } from '../components/ui/Card.jsx';
import { StatusState } from '../components/ui/StatusState.jsx';

export default function Cart() {
  const {
    items,
    subtotal,
    deliveryCharge,
    total,
    hasUnavailable,
    updateQuantity,
    removeItem,
    clearCart
  } = useCart();

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-forest">Shopping Cart</h1>
          <p className="text-sm text-ink/75">Review your food and pharmacy items before checkout.</p>
        </div>
        {items.length > 0 ? (
          <Button variant="ghost" size="sm" onClick={clearCart}>
            Clear Cart
          </Button>
        ) : null}
      </div>

      {items.length === 0 ? (
        <Card className="py-12 text-center space-y-4">
          <div className="mx-auto h-12 w-12 rounded-2xl bg-sage text-forest flex items-center justify-center">
            <ShoppingBag className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h2 className="text-lg font-semibold text-forest">Your cart is empty</h2>
            <p className="text-sm text-ink/70 max-w-md mx-auto">
              Add fresh meals or pharmacy essentials from the catalogue to start an order.
            </p>
          </div>
          <div>
            <Link to="/products">
              <Button>Browse Catalogue</Button>
            </Link>
          </div>
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-3 items-start">
          <div className="lg:col-span-2 space-y-4">
            {hasUnavailable ? (
              <StatusState
                tone="error"
                title="Unavailable item in cart"
                description="Remove unavailable items before proceeding to checkout."
              />
            ) : null}

            {items.map((item) => (
              <Card key={item.productId} padding="p-4 sm:p-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-4 min-w-0">
                    <div className="h-20 w-24 rounded-xl bg-sage/30 overflow-hidden shrink-0 border border-border">
                      {item.image ? (
                        <img src={item.image} alt={item.name} className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-xs text-forest/60">
                          {item.category}
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2">
                        <Badge variant={item.category === 'MEDICINE' ? 'forest' : 'sage'}>
                          {item.category === 'MEDICINE' ? 'Medicine' : 'Food'}
                        </Badge>
                        {item.availability === false ? (
                          <Badge variant="error">Unavailable</Badge>
                        ) : null}
                      </div>
                      <Link
                        to={`/products/${item.productId}`}
                        className="font-semibold text-forest hover:text-pine block truncate"
                      >
                        {item.name}
                      </Link>
                      <p className="text-sm text-ink/70">{formatCurrency(item.price)} each</p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-4">
                    <div className="inline-flex items-center gap-2 rounded-xl border border-border bg-ivory px-2.5 py-1">
                      <button
                        type="button"
                        aria-label={`Decrease ${item.name} quantity`}
                        onClick={() => updateQuantity(item.productId, item.quantity - 1)}
                        className="p-1 text-forest hover:bg-surface rounded-lg cursor-pointer"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="text-sm font-semibold text-forest min-w-[20px] text-center">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        aria-label={`Increase ${item.name} quantity`}
                        onClick={() => updateQuantity(item.productId, item.quantity + 1)}
                        disabled={item.availability === false}
                        className="p-1 text-forest hover:bg-surface rounded-lg disabled:opacity-40 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <span className="font-bold text-forest min-w-[70px] text-right">
                      {formatCurrency(item.price * item.quantity)}
                    </span>

                    <button
                      type="button"
                      aria-label={`Remove ${item.name}`}
                      onClick={() => removeItem(item.productId)}
                      className="p-2 rounded-lg text-ink/60 hover:text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </Card>
            ))}
          </div>

          <Card className="space-y-4 lg:sticky lg:top-24">
            <h2 className="text-lg font-semibold text-forest">Order Summary</h2>
            <div className="space-y-2.5 text-sm border-b border-border pb-4">
              <div className="flex justify-between">
                <span className="text-ink/75">Subtotal</span>
                <span className="font-medium text-ink">{formatCurrency(subtotal)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink/75">Delivery charge</span>
                <span className="font-medium text-pine">
                  {deliveryCharge === 0 ? 'Free' : formatCurrency(deliveryCharge)}
                </span>
              </div>
            </div>

            <div className="flex justify-between items-center text-base font-bold text-forest">
              <span>Total</span>
              <span>{formatCurrency(total)}</span>
            </div>

            {hasUnavailable ? (
              <Button className="w-full" size="lg" disabled>
                Remove unavailable items first
              </Button>
            ) : (
              <Link to="/checkout" className="block">
                <Button className="w-full" size="lg">
                  Proceed to Checkout <ArrowRight className="w-4 h-4" />
                </Button>
              </Link>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
