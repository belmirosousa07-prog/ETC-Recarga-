import { useState } from 'react';
import { AccountView } from './components/AccountView';
import { AdminDashboard } from './components/AdminDashboard';
import { CartDrawer } from './components/CartDrawer';
import { CatalogSection } from './components/CatalogSection';
import { CategoryShowcase } from './components/CategoryShowcase';
import { CheckoutFlow } from './components/CheckoutFlow';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FloatingCalculator } from './components/FloatingCalculator';
import { Footer } from './components/Footer';
import { GlobalNoticeBanner } from './components/GlobalNoticeBanner';
import { Header } from './components/Header';
import { HeroSection } from './components/HeroSection';
import { MasterLoginView } from './components/MasterLoginView';
import { ProductFormModal } from './components/ProductFormModal';
import { SupportView } from './components/SupportView';
import { ToastContainer } from './components/ToastContainer';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { StoreProvider, useStore } from './contexts/StoreContext';
import { AppView, GameCategory, PlayerDetails, Product } from './types';

function EtcRecargaApp() {
  const { addToCart, settings } = useStore();
  const { isAdmin } = useAuth();
  const [activeView, setActiveView] = useState<AppView>('home');
  const [catalogCategory, setCatalogCategory] = useState<'all' | GameCategory>('all');
  const [modalProduct, setModalProduct] = useState<Product | null>(null);
  const [modalMode, setModalMode] = useState<'buy' | 'cart'>('buy');

  const navigate = (view: AppView) => {
    setActiveView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectCategory = (category: GameCategory) => {
    setCatalogCategory(category);
    navigate('catalog');
  };

  const handleBuyNow = (product: Product) => {
    setModalMode('buy');
    setModalProduct(product);
  };

  const handleAddToCartClick = (product: Product) => {
    setModalMode('cart');
    setModalProduct(product);
  };

  const handleConfirmProductForm = (
    product: Product,
    quantity: number,
    playerDetails: PlayerDetails,
    mode: 'buy' | 'cart'
  ) => {
    addToCart(product, quantity, playerDetails);
    setModalProduct(null);
    if (mode === 'buy') {
      navigate('checkout');
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#040915] text-slate-100">
      <Header activeView={activeView} onNavigate={navigate} />
      <GlobalNoticeBanner />

      {settings.maintenanceMode && !isAdmin && activeView !== 'master-login' && (
        <div className="bg-amber-500/15 border-b border-amber-400/30 px-4 py-2.5 text-center text-xs text-amber-100">
          Modo de manutenção ativo: podes navegar no catálogo, mas novas encomendas estão temporariamente pausadas.
        </div>
      )}

      <main className="flex-1 pb-16 md:pb-8">
        {activeView === 'home' && (
          <div className="animate-view-in">
            <HeroSection
              onNavigate={navigate}
              onExploreCatalog={() => {
                setCatalogCategory('all');
                navigate('catalog');
              }}
            />
            <CategoryShowcase onSelectCategory={handleSelectCategory} />
            <CatalogSection
              compactHomeMode
              onBuyNow={handleBuyNow}
              onAddToCart={handleAddToCartClick}
              onViewAllCatalog={() => {
                setCatalogCategory('all');
                navigate('catalog');
              }}
            />
          </div>
        )}

        {activeView === 'catalog' && (
          <div className="animate-view-in">
            <CatalogSection
              key={catalogCategory}
              initialCategory={catalogCategory}
              onBuyNow={handleBuyNow}
              onAddToCart={handleAddToCartClick}
            />
          </div>
        )}

        {activeView === 'checkout' && <CheckoutFlow onNavigate={navigate} />}
        {activeView === 'account' && <AccountView onNavigate={navigate} />}
        {activeView === 'master-login' && <MasterLoginView onNavigate={navigate} />}
        {activeView === 'admin' && <AdminDashboard onNavigate={navigate} />}
        {activeView === 'support' && <SupportView />}
      </main>

      <Footer onNavigate={navigate} />

      <CartDrawer
        onCheckout={() => navigate('checkout')}
        onContinueShopping={() => navigate('catalog')}
      />

      <ProductFormModal
        product={modalProduct}
        mode={modalMode}
        onClose={() => setModalProduct(null)}
        onConfirm={handleConfirmProductForm}
      />

      <FloatingCalculator />
      <ToastContainer />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <StoreProvider>
          <EtcRecargaApp />
        </StoreProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
