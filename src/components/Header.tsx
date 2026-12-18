import {
  Grid2x2,
  Home,
  MessageCircle,
  ShieldCheck,
  ShoppingCart,
  User,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useStore } from '../contexts/StoreContext';
import { AppView } from '../types';
import { BrandLogo } from './BrandLogo';

interface HeaderProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
}

export function Header({ activeView, onNavigate }: HeaderProps) {
  const { user, isAdmin } = useAuth();
  const { cartCount, setIsCartOpen } = useStore();

  const navItems: { id: AppView; label: string }[] = [
    { id: 'home', label: 'Início' },
    { id: 'catalog', label: 'Catálogo' },
    { id: 'support', label: 'Suporte' },
    { id: 'account', label: user ? 'Conta' : 'Entrar' },
  ];

  if (isAdmin) {
    navItems.push({ id: 'admin', label: 'Admin' });
  }

  return (
    <>
      {/* Strict 3-zone Top Bar Contract (Desktop & Compact Mobile) */}
      <header className="sticky top-0 z-40 h-14 md:h-16 bg-[#040915]/88 backdrop-blur-md border-b border-white/[0.08]">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-6 md:gap-8">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="flex items-center whitespace-nowrap shrink-0 focus-visible:rounded-lg"
            aria-label="ETC RECARGA — Página inicial"
          >
            <BrandLogo />
          </button>

          {/* Zone 2: 4–5 Clean Single-Line Nav Links */}
          <nav
            aria-label="Navegação principal"
            className="hidden md:flex items-center gap-7"
          >
            {navItems.map((item) => {
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className={`relative py-1 text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'text-cyan-300'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {item.label}
                  <span
                    className={`absolute left-0 right-0 -bottom-0.5 h-[2px] rounded-full bg-cyan-400 transition-opacity ${
                      active ? 'opacity-100' : 'opacity-0'
                    }`}
                  />
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 Primary Action (Cart) */}
          <button
            type="button"
            onClick={() => setIsCartOpen(true)}
            className="btn-tactile inline-flex items-center gap-2 px-3.5 sm:px-4 h-10 rounded-xl bg-electric-500 hover:bg-electric-400 text-white text-sm font-semibold shadow-lg shadow-blue-600/25 whitespace-nowrap shrink-0"
            aria-label={`Abrir carrinho (${cartCount} itens)`}
          >
            <ShoppingCart className="w-4 h-4 shrink-0" />
            <span>Carrinho</span>
            {cartCount > 0 && (
              <span className="tabular-nums font-mono text-xs bg-white/20 px-1.5 py-0.5 rounded-md">
                {cartCount}
              </span>
            )}
          </button>
        </div>
      </header>

      {/* Mobile Thumb-Zone Bottom Navigation (compact 56px height -> total mobile sticky = 112px <= 15% of tall phones) */}
      <nav
        aria-label="Navegação móvel"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-14 bg-[#060d1f]/95 backdrop-blur-md border-t border-white/[0.08]"
      >
        <div
          className={`grid h-full ${
            isAdmin ? 'grid-cols-5' : 'grid-cols-4'
          } items-center`}
        >
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className={`flex flex-col items-center justify-center h-full gap-0.5 ${
              activeView === 'home' ? 'text-cyan-400' : 'text-slate-400'
            }`}
          >
            <Home className="w-5 h-5" />
            <span className="text-[10px] font-medium whitespace-nowrap">Início</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('catalog')}
            className={`flex flex-col items-center justify-center h-full gap-0.5 ${
              activeView === 'catalog' ? 'text-cyan-400' : 'text-slate-400'
            }`}
          >
            <Grid2x2 className="w-5 h-5" />
            <span className="text-[10px] font-medium whitespace-nowrap">Catálogo</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('support')}
            className={`flex flex-col items-center justify-center h-full gap-0.5 ${
              activeView === 'support' ? 'text-cyan-400' : 'text-slate-400'
            }`}
          >
            <MessageCircle className="w-5 h-5" />
            <span className="text-[10px] font-medium whitespace-nowrap">Suporte</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('account')}
            className={`flex flex-col items-center justify-center h-full gap-0.5 ${
              activeView === 'account' ? 'text-cyan-400' : 'text-slate-400'
            }`}
          >
            <User className="w-5 h-5" />
            <span className="text-[10px] font-medium whitespace-nowrap">Conta</span>
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className={`flex flex-col items-center justify-center h-full gap-0.5 ${
                activeView === 'admin' ? 'text-cyan-400' : 'text-slate-400'
              }`}
            >
              <ShieldCheck className="w-5 h-5" />
              <span className="text-[10px] font-medium whitespace-nowrap">Admin</span>
            </button>
          )}
        </div>
      </nav>
    </>
  );
}
