import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'Ocorreu um erro inesperado na aplicação.',
    };
  }

  componentDidCatch(error: Error): void {
    console.error('ErrorBoundary caught error:', error);
  }

  render() {
    if (this.state.hasError) {
      let readable = 'Não foi possível concluir a operação. Tenta recarregar a página.';
      try {
        const parsed = JSON.parse(this.state.message);
        if (parsed?.error) {
          readable = String(parsed.error);
        }
      } catch {
        if (this.state.message.length < 220) {
          readable = this.state.message;
        }
      }

      return (
        <div className="min-h-screen bg-[#040915] text-slate-100 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#0b1733] border border-cyan-500/20 rounded-2xl p-8 text-center shadow-2xl">
            <div className="w-12 h-12 mx-auto mb-5 rounded-xl bg-rose-500/15 text-rose-300 flex items-center justify-center">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h1 className="text-xl font-bold text-white mb-2">Erro ao carregar secção</h1>
            <p className="text-sm text-slate-300 leading-relaxed mb-6">{readable}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="btn-tactile inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-electric-500 hover:bg-electric-400 text-white text-sm font-semibold"
            >
              <RefreshCw className="w-4 h-4" />
              Recarregar página
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
