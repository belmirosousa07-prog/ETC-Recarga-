import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { collection, doc, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import {
  DEFAULT_PAYMENT_METHODS,
  DEFAULT_SETTINGS,
  INITIAL_PRODUCTS,
} from '../lib/constants';
import { db } from '../lib/firebase';
import {
  AnnouncementRecord,
  CartItem,
  PaymentMethod,
  PlayerDetails,
  Product,
  PromoCodeRecord,
  StoreSettings,
  ToastMessage,
} from '../types';

const CART_STORAGE_KEY = 'etc_recarga_cart_v1';

interface StoreContextValue {
  products: Product[];
  paymentMethods: PaymentMethod[];
  settings: StoreSettings;
  announcements: AnnouncementRecord[];
  promotions: PromoCodeRecord[];
  catalogSyncedWithDb: boolean;
  loadingStore: boolean;
  cart: CartItem[];
  cartCount: number;
  cartSubtotalKz: number;
  isCartOpen: boolean;
  isCalculatorOpen: boolean;
  toasts: ToastMessage[];
  setIsCartOpen: (open: boolean) => void;
  setIsCalculatorOpen: (open: boolean) => void;
  addToCart: (product: Product, quantity: number, playerDetails: PlayerDetails) => void;
  updateCartQuantity: (cartKey: string, quantity: number) => void;
  removeFromCart: (cartKey: string) => void;
  clearCart: () => void;
  refreshStoreData: () => Promise<void>;
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

function loadInitialCart(): CartItem[] {
  try {
    const raw = window.localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [products, setProducts] = useState<Product[]>(INITIAL_PRODUCTS);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>(DEFAULT_PAYMENT_METHODS);
  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_SETTINGS);
  const [announcements, setAnnouncements] = useState<AnnouncementRecord[]>([]);
  const [promotions, setPromotions] = useState<PromoCodeRecord[]>([]);
  const [catalogSyncedWithDb, setCatalogSyncedWithDb] = useState(false);
  const [loadingStore, setLoadingStore] = useState(true);
  const [listenerTick, setListenerTick] = useState(0);

  const [cart, setCart] = useState<CartItem[]>(loadInitialCart);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isCalculatorOpen, setIsCalculatorOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const pushToast = useCallback((toast: Omit<ToastMessage, 'id'>) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // ignore storage quota issues for temporary cart
    }
  }, [cart]);

  // Real-time listeners for store data so Master Admin updates reflect immediately without reload
  useEffect(() => {
    let mounted = true;
    const prodQ = query(collection(db, 'products'), orderBy('sortOrder', 'asc'), limit(150));
    const pmQ = query(collection(db, 'paymentMethods'), orderBy('sortOrder', 'asc'), limit(25));
    const annQ = query(collection(db, 'announcements'), limit(30));
    const promoQ = query(collection(db, 'promotions'), limit(50));

    const unsubProducts = onSnapshot(
      prodQ,
      (snap) => {
        if (!mounted) return;
        if (!snap.empty) {
          setProducts(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Product, 'id'>) })));
          setCatalogSyncedWithDb(true);
        } else {
          setProducts(INITIAL_PRODUCTS);
          setCatalogSyncedWithDb(false);
        }
        setLoadingStore(false);
      },
      () => {
        if (!mounted) return;
        setLoadingStore(false);
      }
    );

    const unsubMethods = onSnapshot(
      pmQ,
      (snap) => {
        if (!mounted) return;
        if (!snap.empty) {
          setPaymentMethods(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PaymentMethod, 'id'>) }))
          );
        } else {
          setPaymentMethods(DEFAULT_PAYMENT_METHODS);
        }
      },
      () => {
        // Keep current fallback methods on listener failure
      }
    );

    const unsubSettings = onSnapshot(
      doc(db, 'settings', 'store_config'),
      (snap) => {
        if (!mounted) return;
        if (snap.exists()) {
          setSettings({ ...DEFAULT_SETTINGS, ...(snap.data() as StoreSettings) });
        }
      },
      () => {
        // Keep current settings on listener failure
      }
    );

    const unsubAnnouncements = onSnapshot(
      annQ,
      (snap) => {
        if (!mounted) return;
        setAnnouncements(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AnnouncementRecord, 'id'>) }))
        );
      },
      () => {
        // Keep empty list on listener failure
      }
    );

    const unsubPromotions = onSnapshot(
      promoQ,
      (snap) => {
        if (!mounted) return;
        setPromotions(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PromoCodeRecord, 'id'>) }))
        );
      },
      () => {
        // Keep empty list on listener failure
      }
    );

    return () => {
      mounted = false;
      unsubProducts();
      unsubMethods();
      unsubSettings();
      unsubAnnouncements();
      unsubPromotions();
    };
  }, [listenerTick]);

  const refreshStoreData = useCallback(async () => {
    setListenerTick((t) => t + 1);
  }, []);

  const addToCart = useCallback(
    (product: Product, quantity: number, playerDetails: PlayerDetails) => {
      const safeQty = Math.max(1, Math.min(20, Math.round(quantity)));
      const normalizedKey = `${product.id}::${playerDetails.playerId.trim().toLowerCase()}::${playerDetails.nicknameOrUsername.trim().toLowerCase()}`;
      setCart((prev) => {
        const existingIndex = prev.findIndex((item) => item.cartKey === normalizedKey);
        if (existingIndex >= 0) {
          return prev.map((item, idx) =>
            idx === existingIndex
              ? { ...item, quantity: Math.min(20, item.quantity + safeQty) }
              : item
          );
        }
        return [
          ...prev,
          {
            cartKey: normalizedKey,
            productId: product.id,
            productName: `${product.name} (${product.category === 'free-fire' ? 'Free Fire' : product.category === 'roblox' ? 'Roblox' : 'DLS'})`,
            category: product.category,
            amountLabel: product.amountLabel,
            imageUrl: product.imageUrl,
            unitPriceKz: product.priceKz,
            quantity: safeQty,
            playerDetails: {
              playerId: playerDetails.playerId.trim(),
              nicknameOrUsername: playerDetails.nicknameOrUsername.trim(),
              extraAccountId: playerDetails.extraAccountId?.trim() || '',
            },
          },
        ];
      });
      pushToast({
        type: 'success',
        title: 'Adicionado ao carrinho',
        description: `${safeQty}x ${product.name}`,
      });
    },
    [pushToast]
  );

  const updateCartQuantity = useCallback((cartKey: string, quantity: number) => {
    const safeQty = Math.round(quantity);
    if (safeQty <= 0) {
      setCart((prev) => prev.filter((item) => item.cartKey !== cartKey));
      return;
    }
    setCart((prev) =>
      prev.map((item) =>
        item.cartKey === cartKey ? { ...item, quantity: Math.min(20, safeQty) } : item
      )
    );
  }, []);

  const removeFromCart = useCallback((cartKey: string) => {
    setCart((prev) => prev.filter((item) => item.cartKey !== cartKey));
  }, []);

  const clearCart = useCallback(() => {
    setCart([]);
  }, []);

  const cartCount = useMemo(
    () => cart.reduce((acc, item) => acc + item.quantity, 0),
    [cart]
  );

  const cartSubtotalKz = useMemo(
    () => cart.reduce((acc, item) => acc + item.unitPriceKz * item.quantity, 0),
    [cart]
  );

  return (
    <StoreContext.Provider
      value={{
        products,
        paymentMethods,
        settings,
        announcements,
        promotions,
        catalogSyncedWithDb,
        loadingStore,
        cart,
        cartCount,
        cartSubtotalKz,
        isCartOpen,
        isCalculatorOpen,
        toasts,
        setIsCartOpen,
        setIsCalculatorOpen,
        addToCart,
        updateCartQuantity,
        removeFromCart,
        clearCart,
        refreshStoreData,
        pushToast,
        dismissToast,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) {
    throw new Error('useStore deve ser utilizado dentro de StoreProvider.');
  }
  return ctx;
}
