import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

const CART_STORAGE_KEY = 'skyppy_cart_v1';
const ADDRESS_STORAGE_KEY = 'skyppy_delivery_address_v1';
export const DELIVERY_CHARGE = 0;

const DEFAULT_ADDRESS = {
  street: '',
  city: '',
  postalCode: '',
  instructions: '',
  formattedAddress: '',
  locationConfirmed: false,
  coordinates: null
};

function readStorage(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

const CartContext = createContext(null);

export function CartProvider({ children }) {
  const [items, setItems] = useState(() => {
    const saved = readStorage(CART_STORAGE_KEY, []);
    return Array.isArray(saved) ? saved : [];
  });

  const [deliveryAddress, setDeliveryAddress] = useState(() => ({
    ...DEFAULT_ADDRESS,
    ...readStorage(ADDRESS_STORAGE_KEY, {})
  }));

  useEffect(() => {
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Ignore storage quota errors
    }
  }, [items]);

  useEffect(() => {
    try {
      window.localStorage.setItem(ADDRESS_STORAGE_KEY, JSON.stringify(deliveryAddress));
    } catch {
      // Ignore storage quota errors
    }
  }, [deliveryAddress]);

  const addItem = useCallback((product, quantity = 1) => {
    if (!product || !product._id || !product.availability) return false;
    const qty = Math.max(1, Math.floor(Number(quantity) || 1));

    setItems((prev) => {
      const idx = prev.findIndex((entry) => entry.productId === product._id);
      if (idx >= 0) {
        return prev.map((entry, i) =>
          i === idx
            ? {
                ...entry,
                name: product.name,
                price: product.price,
                image: product.image,
                category: product.category,
                availability: product.availability,
                quantity: Math.min(20, entry.quantity + qty)
              }
            : entry
        );
      }

      return [
        ...prev,
        {
          productId: product._id,
          name: product.name,
          price: product.price,
          image: product.image || '',
          category: product.category,
          availability: product.availability,
          quantity: Math.min(20, qty)
        }
      ];
    });
    return true;
  }, []);

  const updateQuantity = useCallback((productId, nextQty) => {
    const parsed = Math.floor(Number(nextQty));
    if (!Number.isFinite(parsed) || parsed < 1) {
      setItems((prev) => prev.filter((item) => item.productId !== productId));
      return;
    }

    setItems((prev) =>
      prev.map((item) =>
        item.productId === productId ? { ...item, quantity: Math.min(20, parsed) } : item
      )
    );
  }, []);

  const removeItem = useCallback((productId) => {
    setItems((prev) => prev.filter((item) => item.productId !== productId));
  }, []);

  const clearCart = useCallback(() => {
    setItems([]);
  }, []);

  const saveDeliveryAddress = useCallback((nextAddress) => {
    setDeliveryAddress((prev) => ({ ...prev, ...nextAddress }));
  }, []);

  const summary = useMemo(() => {
    const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);
    const subtotal = Number(
      items.reduce((sum, item) => sum + item.price * item.quantity, 0).toFixed(2)
    );
    const deliveryCharge = items.length > 0 ? DELIVERY_CHARGE : 0;
    const total = Number((subtotal + deliveryCharge).toFixed(2));
    const hasUnavailable = items.some((item) => item.availability === false);

    return { itemCount, subtotal, deliveryCharge, total, hasUnavailable };
  }, [items]);

  const value = useMemo(
    () => ({
      items,
      deliveryAddress,
      ...summary,
      addItem,
      updateQuantity,
      removeItem,
      clearCart,
      saveDeliveryAddress
    }),
    [items, deliveryAddress, summary, addItem, updateQuantity, removeItem, clearCart, saveDeliveryAddress]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error('useCart must be used inside CartProvider');
  }
  return ctx;
}
