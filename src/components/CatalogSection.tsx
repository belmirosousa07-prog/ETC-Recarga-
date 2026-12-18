import { useMemo, useState } from 'react';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import { CATEGORY_INFO } from '../lib/constants';
import { useStore } from '../contexts/StoreContext';
import { GameCategory, Product } from '../types';
import { ProductCard } from './ProductCard';

interface CatalogSectionProps {
  initialCategory?: 'all' | GameCategory;
  compactHomeMode?: boolean;
  onBuyNow: (product: Product) => void;
  onAddToCart: (product: Product) => void;
  onViewAllCatalog?: () => void;
}

export function CatalogSection({
  initialCategory = 'all',
  compactHomeMode = false,
  onBuyNow,
  onAddToCart,
  onViewAllCatalog,
}: CatalogSectionProps) {
  const { products, loadingStore } = useStore();
  const [selectedCategory, setSelectedCategory] = useState<'all' | GameCategory>(
    initialCategory
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyAvailable, setOnlyAvailable] = useState(false);

  const activeProducts = useMemo(
    () => products.filter((p) => p.active !== false),
    [products]
  );

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeProducts.filter((product) => {
      if (selectedCategory !== 'all' && product.category !== selectedCategory) {
        return false;
      }
      if (onlyAvailable && !product.available) {
        return false;
      }
      if (q) {
        const hay = `${product.name} ${product.amountLabel} ${product.description} ${CATEGORY_INFO[product.category].name}`.toLowerCase();
        return hay.includes(q);
      }
      return true;
    });
  }, [activeProducts, selectedCategory, searchQuery, onlyAvailable]);

  const displayedProducts = useMemo(() => {
    if (compactHomeMode && selectedCategory === 'all' && !searchQuery.trim()) {
      return activeProducts.filter((p) => p.featured || p.popular).slice(0, 6);
    }
    return filteredProducts;
  }, [compactHomeMode, selectedCategory, searchQuery, activeProducts, filteredProducts]);

  const categories: { id: 'all' | GameCategory; label: string }[] = [
    { id: 'all', label: 'Todos' },
    { id: 'free-fire', label: 'Free Fire' },
    { id: 'roblox', label: 'Roblox' },
    { id: 'dream-league-soccer', label: 'Dream League Soccer' },
  ];

  return (
    <section id="catalogo" className="max-w-7xl mx-auto px-4 sm:px-6 py-12 md:py-16">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
        <div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
            {compactHomeMode ? 'Produtos em destaque' : 'Catálogo de produtos'}
          </h2>
          <p className="text-sm text-slate-400 mt-1.5">
            {compactHomeMode
              ? 'Os pacotes mais procurados de Free Fire, Roblox e Dream League Soccer.'
              : `${filteredProducts.length} pacote${filteredProducts.length === 1 ? '' : 's'} disponível${filteredProducts.length === 1 ? '' : 's'} em Kwanzas (Kz).`}
          </p>
        </div>

        {/* Search input */}
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Pesquisar diamantes, Robux, passe..."
            className="w-full h-11 pl-10 pr-9 rounded-xl bg-[#071024] border border-white/[0.12] text-sm text-white placeholder:text-slate-500 focus:border-cyan-400"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white"
              aria-label="Limpar pesquisa"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Category segmented filter bar + availability toggle */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-8">
        <div
          role="tablist"
          aria-label="Filtrar por categoria"
          className="flex items-center gap-1 p-1 rounded-xl bg-[#071024] border border-white/[0.08] overflow-x-auto"
        >
          {categories.map((cat) => {
            const active = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                role="tab"
                aria-selected={active}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`h-9 px-3.5 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-electric-500 text-white shadow-sm'
                    : 'text-slate-300 hover:text-white hover:bg-white/[0.05]'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setOnlyAvailable((v) => !v)}
          className={`h-10 px-3.5 rounded-xl border text-xs font-medium inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors self-start sm:self-auto ${
            onlyAvailable
              ? 'bg-cyan-500/15 border-cyan-400/40 text-cyan-200'
              : 'bg-[#071024] border-white/[0.1] text-slate-300 hover:text-white'
          }`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span>Apenas disponíveis</span>
        </button>
      </div>

      {/* Loading skeleton */}
      {loadingStore && products.length === 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="rounded-2xl bg-[#071024] border border-white/[0.06] h-96 animate-pulse"
            />
          ))}
        </div>
      ) : displayedProducts.length === 0 ? (
        <div className="rounded-2xl bg-[#071024] border border-white/[0.08] p-12 text-center">
          <p className="text-base font-semibold text-white mb-2">
            Nenhum produto encontrado
          </p>
          <p className="text-sm text-slate-400 mb-5">
            Tenta outra palavra-chave ou limpa os filtros ativos.
          </p>
          <button
            type="button"
            onClick={() => {
              setSelectedCategory('all');
              setSearchQuery('');
              setOnlyAvailable(false);
            }}
            className="btn-tactile px-4 h-10 rounded-xl bg-electric-500 text-white text-sm font-semibold"
          >
            Mostrar todos os produtos
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {displayedProducts.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              onBuyNow={onBuyNow}
              onAddToCart={onAddToCart}
            />
          ))}
        </div>
      )}

      {compactHomeMode && onViewAllCatalog && (
        <div className="mt-10 text-center">
          <button
            type="button"
            onClick={onViewAllCatalog}
            className="btn-tactile h-12 px-7 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.14] text-white text-sm font-semibold"
          >
            Ver todos os {activeProducts.length} produtos do catálogo
          </button>
        </div>
      )}
    </section>
  );
}
