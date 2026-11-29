import { Link } from 'react-router-dom';
import { Minus, Plus, ShoppingBag } from 'lucide-react';
import { useCart } from '../../context/CartContext.jsx';
import { formatCurrency } from '../../utils/format.js';
import { Badge } from '../ui/Badge.jsx';
import { Button } from '../ui/Button.jsx';
import { Card } from '../ui/Card.jsx';

export function ProductCard({ product }) {
  const { items, addItem, updateQuantity } = useCart();
  const cartEntry = items.find((item) => item.productId === product._id);

  return (
    <Card padding="p-0" className="overflow-hidden flex flex-col justify-between group hover:border-pine/50 transition-colors">
      <div>
        <Link to={`/products/${product._id}`} className="block relative aspect-[4/3] bg-sage/30 overflow-hidden">
          {product.image ? (
            <img
              src={product.image}
              alt={product.name}
              loading="lazy"
              className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-sm font-medium text-forest/60">
              {product.category === 'MEDICINE' ? 'Pharmacy Care' : 'Fresh Kitchen'}
            </div>
          )}
          <div className="absolute top-3 left-3 flex items-center gap-1.5">
            <Badge variant={product.category === 'MEDICINE' ? 'forest' : 'sage'}>
              {product.category === 'MEDICINE' ? 'Medicine' : 'Food'}
            </Badge>
          </div>
          {!product.availability ? (
            <div className="absolute top-3 right-3">
              <Badge variant="error">Unavailable</Badge>
            </div>
          ) : null}
        </Link>

        <div className="p-4 sm:p-5 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <Link
              to={`/products/${product._id}`}
              className="font-semibold text-base text-forest hover:text-pine transition-colors line-clamp-1"
            >
              {product.name}
            </Link>
            <span className="font-bold text-forest shrink-0">{formatCurrency(product.price)}</span>
          </div>
          <p className="text-sm text-ink/75 line-clamp-2 leading-relaxed">{product.description}</p>
        </div>
      </div>

      <div className="px-4 sm:px-5 pb-4 sm:pb-5 pt-1 flex items-center justify-between gap-2">
        <Link
          to={`/products/${product._id}`}
          className="text-xs font-semibold text-pine hover:text-forest transition-colors"
        >
          View details
        </Link>

        {cartEntry ? (
          <div className="inline-flex items-center gap-2 bg-sage/60 rounded-xl px-2 py-1 border border-pine/20">
            <button
              type="button"
              aria-label={`Decrease quantity of ${product.name}`}
              onClick={() => updateQuantity(product._id, cartEntry.quantity - 1)}
              className="p-1 rounded-lg hover:bg-surface text-forest cursor-pointer"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span className="text-sm font-semibold text-forest min-w-[18px] text-center">
              {cartEntry.quantity}
            </span>
            <button
              type="button"
              aria-label={`Increase quantity of ${product.name}`}
              onClick={() => updateQuantity(product._id, cartEntry.quantity + 1)}
              disabled={!product.availability}
              className="p-1 rounded-lg hover:bg-surface text-forest disabled:opacity-40 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <Button
            size="sm"
            variant="primary"
            disabled={!product.availability}
            onClick={() => addItem(product, 1)}
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            {product.availability ? 'Add' : 'Out of stock'}
          </Button>
        )}
      </div>
    </Card>
  );
}
