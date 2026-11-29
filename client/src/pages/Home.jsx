import { useCallback, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Clock, HeartPulse, MapPin, Search, ShieldCheck, Utensils } from 'lucide-react';
import { useCart } from '../context/CartContext.jsx';
import { useAsyncFetch } from '../hooks/useAsyncFetch.js';
import { fetchProducts } from '../services/productService.js';
import { ProductCard } from '../components/products/ProductCard.jsx';
import { ProductSkeleton } from '../components/products/ProductSkeleton.jsx';
import { Badge } from '../components/ui/Badge.jsx';
import { Button } from '../components/ui/Button.jsx';
import { Card } from '../components/ui/Card.jsx';
import { StatusState } from '../components/ui/StatusState.jsx';

export default function Home() {
  const navigate = useNavigate();
  const { deliveryAddress } = useCart();
  const [heroQuery, setHeroQuery] = useState('');

  const fetchPreview = useCallback(async () => {
    const [foodRes, medRes] = await Promise.all([
      fetchProducts({ category: 'FOOD', availability: true }),
      fetchProducts({ category: 'MEDICINE', availability: true })
    ]);
    return {
      food: (foodRes.products || []).slice(0, 4),
      medicine: (medRes.products || []).slice(0, 4)
    };
  }, []);

  const {
    loading,
    error,
    data,
    reload: loadCatalogPreview
  } = useAsyncFetch(fetchPreview, { initialData: { food: [], medicine: [] } });

  const state = {
    loading,
    error,
    food: data?.food || [],
    medicine: data?.medicine || []
  };

  function handleHeroSearch(e) {
    e.preventDefault();
    const q = heroQuery.trim();
    navigate(q ? `/products?search=${encodeURIComponent(q)}` : '/products');
  }

  return (
    <div className="space-y-14 pb-8">
      <section className="bg-forest text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 lg:py-16 grid gap-10 lg:grid-cols-12 items-center">
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-pine/30 border border-white/15 text-xs font-medium text-sage">
              <MapPin className="w-3.5 h-3.5" />
              <span>
                Delivering to{' '}
                {deliveryAddress.street
                  ? `${deliveryAddress.street}, ${deliveryAddress.city}`
                  : deliveryAddress.city || 'Bengaluru'}
              </span>
              <Link to="/profile" className="underline ml-1 hover:text-white">
                Change
              </Link>
            </div>

            <h1 className="text-3xl sm:text-5xl font-bold leading-[1.12] tracking-tight">
              Chef-prepared meals and trusted pharmacy care, at your door.
            </h1>

            <p className="text-base sm:text-lg text-sage/90 max-w-xl leading-relaxed">
              Order wholesome meals and daily healthcare essentials in a single checkout, backed by
              transparent milestone updates from kitchen or pharmacy to doorstep.
            </p>

            <form onSubmit={handleHeroSearch} className="flex flex-col sm:flex-row gap-2.5 max-w-xl">
              <label htmlFor="hero-search" className="sr-only">
                Search meals or medicines
              </label>
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-ink/50 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="hero-search"
                  type="search"
                  value={heroQuery}
                  onChange={(e) => setHeroQuery(e.target.value)}
                  placeholder="Try chicken bowl, pizza, paracetamol..."
                  className="w-full pl-10 pr-4 py-3 rounded-xl bg-white text-ink text-sm placeholder:text-ink/50 focus:outline-none focus:ring-2 focus:ring-sage"
                />
              </div>
              <Button
                type="submit"
                size="lg"
                className="bg-pine hover:bg-sage hover:text-forest text-white shrink-0"
              >
                Search Catalogue
              </Button>
            </form>

            <div className="flex flex-wrap gap-3 pt-1">
              <Link to="/products?category=FOOD">
                <Button variant="secondary" size="md">
                  <Utensils className="w-4 h-4" /> Explore Food
                </Button>
              </Link>
              <Link to="/products?category=MEDICINE">
                <Button
                  variant="outline"
                  size="md"
                  className="bg-transparent border-white/30 text-white hover:bg-white/10 hover:text-white hover:border-white"
                >
                  <HeartPulse className="w-4 h-4" /> Explore Medicine
                </Button>
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-3xl overflow-hidden border border-white/15 shadow-lg bg-pine/20 aspect-[4/3]">
              <img
                src="https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=1000&q=80"
                alt="Freshly prepared meals ready for delivery"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-14">
        <section className="grid gap-4 md:grid-cols-2">
          <Link to="/products?category=FOOD" className="group">
            <Card className="h-full flex items-center justify-between gap-4 hover:border-pine transition-colors">
              <div className="space-y-2">
                <Badge variant="sage">Fresh Kitchen</Badge>
                <h2 className="text-xl font-bold text-forest group-hover:text-pine transition-colors">
                  Food &amp; Nourishing Bowls
                </h2>
                <p className="text-sm text-ink/75 max-w-sm">
                  Artisan sourdough, warm grain bowls, soups, and recovery smoothies made fresh.
                </p>
              </div>
              <span className="h-11 w-11 rounded-2xl bg-sage text-forest flex items-center justify-center shrink-0 group-hover:bg-forest group-hover:text-white transition-colors">
                <ArrowRight className="w-5 h-5" />
              </span>
            </Card>
          </Link>

          <Link to="/products?category=MEDICINE" className="group">
            <Card className="h-full flex items-center justify-between gap-4 hover:border-pine transition-colors">
              <div className="space-y-2">
                <Badge variant="forest">Pharmacy Care</Badge>
                <h2 className="text-xl font-bold text-forest group-hover:text-pine transition-colors">
                  Medicines &amp; First Aid
                </h2>
                <p className="text-sm text-ink/75 max-w-sm">
                  Fever relief, oral rehydration salts, sterile dressings, and daily wellness care.
                </p>
              </div>
              <span className="h-11 w-11 rounded-2xl bg-sage text-forest flex items-center justify-center shrink-0 group-hover:bg-forest group-hover:text-white transition-colors">
                <ArrowRight className="w-5 h-5" />
              </span>
            </Card>
          </Link>
        </section>

        {state.error ? (
          <StatusState
            tone="error"
            title="Could not load featured products"
            description={state.error}
            actionLabel="Retry"
            onAction={loadCatalogPreview}
          />
        ) : null}

        <section className="space-y-5">
          <div className="flex items-end justify-between gap-4">
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-pine">
                From the Kitchen
              </span>
              <h2 className="text-2xl font-bold text-forest">Featured Food</h2>
            </div>
            <Link
              to="/products?category=FOOD"
              className="text-sm font-semibold text-forest hover:text-pine inline-flex items-center gap-1"
            >
              View all food <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          {state.loading ? (
            <ProductSkeleton count={4} />
          ) : state.food.length === 0 ? (
            <StatusState
              tone="empty"
              title="No food items available right now"
              description="Check back soon or browse pharmacy essentials."
            />
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {state.food.map((product) => (
                <ProductCard key={product._id} product={product} />
              ))}
            </div>
          )}
        </section>

        <section className="space-y-5">
          <div className="flex items-end justify-between gap-4">
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-pine">
                Trusted Pharmacy Essentials
              </span>
              <h2 className="text-2xl font-bold text-forest">Popular Medicines</h2>
            </div>
            <Link
              to="/products?category=MEDICINE"
              className="text-sm font-semibold text-forest hover:text-pine inline-flex items-center gap-1"
            >
              View all medicines <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          {state.loading ? (
            <ProductSkeleton count={4} />
          ) : state.medicine.length === 0 ? (
            <StatusState
              tone="empty"
              title="No medicine items available right now"
              description="Browse fresh food options or check back shortly."
            />
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {state.medicine.map((product) => (
                <ProductCard key={product._id} product={product} />
              ))}
            </div>
          )}
        </section>

        <section className="grid gap-5 md:grid-cols-3">
          <Card className="space-y-2 bg-sage/35 border-pine/20">
            <Clock className="w-5 h-5 text-forest" />
            <h3 className="font-semibold text-forest">Clear Order Milestones</h3>
            <p className="text-sm text-ink/75">
              Follow every stage from placement and acceptance through pickup and delivery.
            </p>
          </Card>
          <Card className="space-y-2 bg-sage/35 border-pine/20">
            <ShieldCheck className="w-5 h-5 text-forest" />
            <h3 className="font-semibold text-forest">Verified Handling</h3>
            <p className="text-sm text-ink/75">
              Meals and pharmacy packs are kept separated in sealed transit compartments.
            </p>
          </Card>
          <Card className="space-y-2 bg-sage/35 border-pine/20">
            <HeartPulse className="w-5 h-5 text-forest" />
            <h3 className="font-semibold text-forest">Transparent Pricing</h3>
            <p className="text-sm text-ink/75">
              Authoritative server-verified totals with complimentary standard delivery today.
            </p>
          </Card>
        </section>
      </div>
    </div>
  );
}
