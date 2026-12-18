import { useEffect, useState } from 'react';
import { Download, FileText, Loader2, X } from 'lucide-react';
import { fetchReceiptFileUrl } from '../lib/firestoreService';
import { formatFileSize } from '../lib/formatters';
import { OrderReceipt } from '../types';

interface ReceiptPreviewModalProps {
  orderId: string;
  receipt: OrderReceipt | null;
  onClose: () => void;
}

export function ReceiptPreviewModal({
  orderId,
  receipt,
  onClose,
}: ReceiptPreviewModalProps) {
  const [loading, setLoading] = useState(false);
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!receipt) {
      setFileUrl(null);
      setError('');
      return;
    }
    let active = true;
    let objectUrlToRevoke: string | null = null;

    setLoading(true);
    setError('');
    setFileUrl(null);

    fetchReceiptFileUrl(orderId, receipt)
      .then((url) => {
        if (!active) {
          if (url && url.startsWith('blob:')) URL.revokeObjectURL(url);
          return;
        }
        if (url && url.startsWith('blob:')) objectUrlToRevoke = url;
        setFileUrl(url);
        if (!url) {
          setError('Não foi possível localizar o ficheiro deste comprovativo.');
        }
      })
      .catch(() => {
        if (active) setError('Erro ao carregar o ficheiro do comprovativo.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      if (objectUrlToRevoke) URL.revokeObjectURL(objectUrlToRevoke);
    };
  }, [orderId, receipt]);

  if (!receipt) return null;

  const isPdf = receipt.mimeType === 'application/pdf';

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-[#02050d]/85 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Pré-visualização do comprovativo"
    >
      <div className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl bg-[#071024] border border-white/[0.14] shadow-2xl overflow-hidden animate-view-in">
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-white/[0.08]">
          <div className="min-w-0 flex items-center gap-2.5">
            <FileText className="w-5 h-5 text-cyan-400 shrink-0" />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-white truncate">{receipt.fileName}</p>
              <p className="text-xs text-slate-400 font-mono tabular-nums">
                {formatFileSize(receipt.sizeBytes)} · {receipt.verificationStatus}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.08]"
            aria-label="Fechar pré-visualização"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 flex flex-col items-center justify-center min-h-[260px] bg-[#040915]">
          {loading ? (
            <div className="flex flex-col items-center gap-2 text-slate-400 text-xs">
              <Loader2 className="w-6 h-6 animate-spin text-cyan-400" />
              <span>A carregar comprovativo privado...</span>
            </div>
          ) : error ? (
            <p className="text-sm text-rose-300 text-center max-w-sm">{error}</p>
          ) : fileUrl ? (
            isPdf ? (
              <div className="w-full flex flex-col items-center gap-4">
                <iframe
                  src={fileUrl}
                  title={receipt.fileName}
                  className="w-full h-[55vh] rounded-xl border border-white/[0.1] bg-white"
                />
                <a
                  href={fileUrl}
                  download={receipt.fileName}
                  className="btn-tactile h-10 px-5 rounded-xl bg-electric-500 hover:bg-electric-400 text-white text-xs font-semibold inline-flex items-center gap-2"
                >
                  <Download className="w-4 h-4" />
                  Descarregar PDF
                </a>
              </div>
            ) : (
              <img
                src={fileUrl}
                alt={`Comprovativo ${receipt.fileName}`}
                className="max-w-full max-h-[65vh] rounded-xl object-contain border border-white/[0.1]"
              />
            )
          ) : null}
        </div>

        {fileUrl && !isPdf && (
          <div className="px-5 py-3.5 border-t border-white/[0.08] flex justify-end gap-2 bg-[#071024]">
            <a
              href={fileUrl}
              download={receipt.fileName}
              className="btn-tactile h-9 px-4 rounded-lg bg-electric-500 hover:bg-electric-400 text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              Descarregar imagem
            </a>
          </div>
        )}
      </div>
    </div>
  );
}
