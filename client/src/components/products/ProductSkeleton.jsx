import { Card } from '../ui/Card.jsx';

export function ProductSkeleton({ count = 4 }) {
  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4" aria-label="Loading products">
      {Array.from({ length: count }).map((_, index) => (
        <Card key={index} padding="p-0" className="overflow-hidden animate-pulse">
          <div className="aspect-[4/3] bg-sage/40" />
          <div className="p-5 space-y-3">
            <div className="flex justify-between gap-4">
              <div className="h-4 bg-sage/50 rounded w-2/3" />
              <div className="h-4 bg-sage/50 rounded w-12" />
            </div>
            <div className="h-3 bg-border rounded w-full" />
            <div className="h-3 bg-border rounded w-4/5" />
            <div className="pt-2 flex justify-between items-center">
              <div className="h-3 bg-border rounded w-16" />
              <div className="h-8 bg-sage/50 rounded-lg w-20" />
            </div>
          </div>
        </Card>
      ))}
    </div>
  );
}
