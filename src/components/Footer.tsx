import { ExternalLink, Mail, MessageCircle, ShieldCheck } from 'lucide-react';
import { useStore } from '../contexts/StoreContext';
import { WHATSAPP_SUPPORT_URL } from '../lib/constants';
import { AppView } from '../types';
import { BrandLogo } from './BrandLogo';

interface FooterProps {
  onNavigate: (view: AppView) => void;
}

export function Footer({ onNavigate }: FooterProps) {
  const { settings } = useStore();

  return (
    <footer className="border-t border-white/[0.08] bg-[#040915] pt-14 pb-24 md:pb-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-10 pb-12 border-b border-white/[0.07]">
          <div className="md:col-span-2">
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="mb-4 block"
            >
              <BrandLogo />
            </button>
            <p className="text-sm text-slate-400 max-w-md leading-relaxed">
              Plataforma profissional de comércio digital em Angola especializada em recargas de Free Fire, Roblox e Dream League Soccer com pagamento em Kwanzas (Kz).
            </p>
            <p className="text-xs text-slate-500 mt-4">
              Angola · Moeda principal: Kwanza (Kz) · Nunca pedimos palavras-passe de jogos.
            </p>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-white mb-4">Navegação</h3>
            <ul className="space-y-2.5 text-sm text-slate-400">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('home')}
                  className="hover:text-cyan-300 transition-colors"
                >
                  Página inicial
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('catalog')}
                  className="hover:text-cyan-300 transition-colors"
                >
                  Catálogo de produtos
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('account')}
                  className="hover:text-cyan-300 transition-colors"
                >
                  Minha conta e encomendas
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('support')}
                  className="hover:text-cyan-300 transition-colors"
                >
                  Suporte e contactos
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('master-login')}
                  className="hover:text-cyan-300 transition-colors inline-flex items-center gap-1.5 text-slate-300"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Entrar como Administrador</span>
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-white mb-4">Contactos e redes</h3>
            <div className="space-y-2.5">
              <a
                href={WHATSAPP_SUPPORT_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[#0b1733] border border-white/[0.08] hover:border-emerald-400/40 text-sm text-slate-200 hover:text-white transition-colors"
              >
                <span className="inline-flex items-center gap-2">
                  <MessageCircle className="w-4 h-4 text-emerald-400" />
                  WhatsApp
                </span>
                <ExternalLink className="w-3.5 h-3.5 text-slate-500" />
              </a>
              <a
                href={settings.tiktokUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[#0b1733] border border-white/[0.08] hover:border-cyan-400/40 text-sm text-slate-200 hover:text-white transition-colors"
              >
                <span>TikTok</span>
                <ExternalLink className="w-3.5 h-3.5 text-slate-500" />
              </a>
              <a
                href={settings.facebookUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[#0b1733] border border-white/[0.08] hover:border-blue-400/40 text-sm text-slate-200 hover:text-white transition-colors"
              >
                <span>Facebook</span>
                <ExternalLink className="w-3.5 h-3.5 text-slate-500" />
              </a>
              <a
                href={`mailto:${settings.supportEmail}`}
                className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-[#0b1733] border border-white/[0.08] hover:border-cyan-400/40 text-sm text-slate-200 hover:text-white transition-colors truncate"
              >
                <Mail className="w-4 h-4 text-cyan-400 shrink-0" />
                <span className="truncate">{settings.supportEmail}</span>
              </a>
            </div>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <p>© {new Date().getFullYear()} ETC RECARGA. Todos os direitos reservados.</p>
          <p>Pagamentos em Angola · Free Fire · Roblox · Dream League Soccer</p>
        </div>
      </div>
    </footer>
  );
}
