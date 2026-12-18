import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  Database,
  Download,
  Edit3,
  Eye,
  FileText,
  HardDriveDownload,
  KeyRound,
  LayoutDashboard,
  Loader2,
  Lock,
  LogOut,
  Megaphone,
  Menu,
  MessageCircle,
  Package,
  Plus,
  RefreshCw,
  Save,
  Settings2,
  ShieldCheck,
  Trash2,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { useAuth } from '../contexts/AuthContext';
import { useStore } from '../contexts/StoreContext';
import {
  ADMIN_EMAIL,
  MEDIA_ASSETS,
  ORDER_STATUSES,
  STATUS_META,
} from '../lib/constants';
import { db } from '../lib/firebase';
import {
  fetchOrderDetails,
  processOrderRefundAdmin,
  removeProduct,
  savePaymentMethod,
  saveProduct,
  saveStoreSettings,
  seedInitialStoreData,
  updateOrderStatusAdmin,
  updateReceiptVerificationAdmin,
} from '../lib/firestoreService';
import {
  buildWhatsAppOrderUrl,
  csvEscape,
  formatDateTimePt,
  formatFileSize,
  formatKz,
  sanitizeId,
} from '../lib/formatters';
import {
  AdminLogRecord,
  AdminRoleRecord,
  AppView,
  GameCategory,
  OrderHistoryEntry,
  OrderItem,
  OrderReceipt,
  OrderRecord,
  OrderStatus,
  PaymentMethod,
  Product,
  StoreSettings,
  SystemErrorRecord,
  UserProfile,
} from '../types';
import {
  AnnouncementsPromosPanel,
  BackupRecoveryPanel,
  ErrorsLogsPanel,
  SessionsAdminsPanel,
  UsersPanel,
} from './MasterAdminPanels';
import { ReceiptPreviewModal } from './ReceiptPreviewModal';

type MasterTab =
  | 'overview'
  | 'users'
  | 'orders'
  | 'finance'
  | 'products'
  | 'controls'
  | 'announcements'
  | 'sessions'
  | 'errors'
  | 'backup';

interface AdminDashboardProps {
  onNavigate?: (view: AppView) => void;
}

export function AdminDashboard({ onNavigate }: AdminDashboardProps) {
  const {
    user,
    isAdmin,
    isPrimaryAdmin,
    authReady,
    masterSessionToken,
    masterSession,
    logoutMaster,
  } = useAuth();
  const {
    products,
    paymentMethods,
    settings,
    announcements,
    promotions,
    catalogSyncedWithDb,
    refreshStoreData,
    pushToast,
  } = useStore();

  const [tab, setTab] = useState<MasterTab>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Live real-time admin collections
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [logs, setLogs] = useState<AdminLogRecord[]>([]);
  const [systemErrors, setSystemErrors] = useState<SystemErrorRecord[]>([]);
  const [adminRoles, setAdminRoles] = useState<AdminRoleRecord[]>([]);
  const [seeding, setSeeding] = useState(false);

  // Order detail & refund state
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [selectedOrder, setSelectedOrder] = useState<OrderRecord | null>(null);
  const [orderDetails, setOrderDetails] = useState<{
    items: OrderItem[];
    history: OrderHistoryEntry[];
    receipts: OrderReceipt[];
  } | null>(null);
  const [nextStatus, setNextStatus] = useState<OrderStatus>('Em verificação');
  const [statusNote, setStatusNote] = useState('');
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [previewReceipt, setPreviewReceipt] = useState<OrderReceipt | null>(null);

  // Refund modal/form inside order detail
  const [refundStatus, setRefundStatus] = useState<'requested' | 'approved' | 'rejected'>('requested');
  const [refundAmount, setRefundAmount] = useState(0);
  const [refundNote, setRefundNote] = useState('');
  const [savingRefund, setSavingRefund] = useState(false);

  // Product editor state
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [isNewProduct, setIsNewProduct] = useState(false);
  const [savingProduct, setSavingProduct] = useState(false);

  // Settings & payments state
  const [settingsDraft, setSettingsDraft] = useState<StoreSettings>(settings);
  const [savingSettings, setSavingSettings] = useState(false);
  const [methodsDraft, setMethodsDraft] = useState<PaymentMethod[]>(paymentMethods);
  const [savingMethodId, setSavingMethodId] = useState<string | null>(null);

  useEffect(() => {
    setSettingsDraft(settings);
  }, [settings]);

  useEffect(() => {
    setMethodsDraft(paymentMethods);
  }, [paymentMethods]);

  const hasFullMasterAccess = Boolean(user && isAdmin && masterSessionToken);

  // Real-time onSnapshot listeners when fully authenticated in Master Panel
  useEffect(() => {
    if (!hasFullMasterAccess) return;

    const unsubOrders = onSnapshot(
      query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(250)),
      (snap) => {
        setOrders(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<OrderRecord, 'id'>) })));
      },
      () => {}
    );

    const unsubUsers = onSnapshot(
      query(collection(db, 'users'), limit(500)),
      (snap) => {
        setUsers(snap.docs.map((d) => ({ ...(d.data() as UserProfile), uid: d.id })));
      },
      () => {}
    );

    const unsubLogs = onSnapshot(
      query(collection(db, 'adminLogs'), orderBy('createdAt', 'desc'), limit(150)),
      (snap) => {
        setLogs(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdminLogRecord, 'id'>) })));
      },
      () => {}
    );

    const unsubErrors = onSnapshot(
      query(collection(db, 'systemErrors'), orderBy('createdAt', 'desc'), limit(150)),
      (snap) => {
        setSystemErrors(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SystemErrorRecord, 'id'>) }))
        );
      },
      () => {}
    );

    const unsubAdmins = onSnapshot(
      collection(db, 'admins'),
      (snap) => {
        setAdminRoles(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdminRoleRecord, 'id'>) }))
        );
      },
      () => {}
    );

    return () => {
      unsubOrders();
      unsubUsers();
      unsubLogs();
      unsubErrors();
      unsubAdmins();
    };
  }, [hasFullMasterAccess]);

  const metrics = useMemo(() => {
    const confirmedStatuses: OrderStatus[] = [
      'Pagamento confirmado',
      'Em processamento',
      'Entregue',
    ];
    const confirmedOrders = orders.filter((o) => confirmedStatuses.includes(o.status));
    const pendingOrders = orders.filter((o) =>
      ['Aguardando pagamento', 'Comprovativo recebido', 'Em verificação'].includes(o.status)
    );
    const rejectedOrders = orders.filter((o) => ['Rejeitado', 'Cancelado'].includes(o.status));
    const totalVolumeKz = orders.reduce((acc, o) => acc + (o.totalKz || 0), 0);
    const confirmedRevenueKz = confirmedOrders.reduce((acc, o) => acc + (o.totalKz || 0), 0);
    const feesKz = confirmedOrders.reduce((acc, o) => acc + (o.feeKz || 0), 0);
    const commPct = Number(settings.platformCommissionPercent || 0);
    const commissionsKz = Math.round((confirmedRevenueKz * commPct) / 100);
    const refundsApprovedKz = orders
      .filter((o) => o.refundStatus === 'approved')
      .reduce((acc, o) => acc + (o.refundAmountKz || 0), 0);

    const activeUsers = users.filter((u) => (u.accountStatus || 'active') === 'active').length;
    const inactiveUsers = users.length - activeUsers;
    const availableProducts = products.filter((p) => p.active && p.available).length;
    const outOfStockProducts = products.filter((p) => !p.available).length;

    return {
      totalUsers: users.length,
      activeUsers,
      inactiveUsers,
      totalOrders: orders.length,
      totalVolumeKz,
      confirmedCount: confirmedOrders.length,
      pendingCount: pendingOrders.length,
      rejectedCount: rejectedOrders.length,
      deliveredCount: orders.filter((o) => o.status === 'Entregue').length,
      confirmedRevenueKz,
      feesKz,
      commissionsKz,
      refundsApprovedKz,
      availableProducts,
      outOfStockProducts,
      openErrors: systemErrors.filter((e) => !e.resolved).length,
    };
  }, [orders, users, products, settings.platformCommissionPercent, systemErrors]);

  const statusDistribution = useMemo(() => {
    const max = Math.max(1, orders.length);
    return ORDER_STATUSES.map((st) => {
      const count = orders.filter((o) => o.status === st).length;
      return { status: st, count, pct: Math.round((count / max) * 100) };
    });
  }, [orders]);

  // Daily volume SVG bar chart (last 7 days from live orders)
  const revenueByDay = useMemo(() => {
    const days: { label: string; key: string; value: number }[] = [];
    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date();
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString('pt-AO', { day: '2-digit', month: '2-digit' });
      days.push({ label, key, value: 0 });
    }
    for (const o of orders) {
      const raw = o.createdAt as { toDate?: () => Date } | string | Date | undefined;
      let date: Date | null = null;
      if (raw && typeof raw === 'object' && 'toDate' in raw && typeof raw.toDate === 'function') {
        date = raw.toDate();
      } else if (raw instanceof Date) {
        date = raw;
      } else if (typeof raw === 'string') {
        const parsed = new Date(raw);
        if (!Number.isNaN(parsed.getTime())) date = parsed;
      }
      if (!date) continue;
      const key = date.toISOString().slice(0, 10);
      const bucket = days.find((b) => b.key === key);
      if (bucket) bucket.value += o.totalKz || 0;
    }
    return days;
  }, [orders]);

  const maxDayVal = Math.max(1, ...revenueByDay.map((d) => d.value));

  const filteredOrders = useMemo(() => {
    if (statusFilter === 'all') return orders;
    return orders.filter((o) => o.status === statusFilter);
  }, [orders, statusFilter]);

  const actor = useMemo(
    () => ({ uid: user?.uid || '', email: user?.email || ADMIN_EMAIL }),
    [user]
  );

  const openOrder = async (order: OrderRecord) => {
    setSelectedOrder(order);
    setNextStatus(order.status);
    setStatusNote('');
    setRefundStatus(
      order.refundStatus && order.refundStatus !== 'none' ? order.refundStatus : 'requested'
    );
    setRefundAmount(order.refundAmountKz || order.totalKz || 0);
    setRefundNote(order.refundNote || '');
    setOrderDetails(null);
    try {
      const details = await fetchOrderDetails(order.id);
      setOrderDetails(details);
    } catch {
      pushToast({ type: 'error', title: 'Erro ao carregar detalhes da encomenda' });
    }
  };

  const handleSeedDatabase = async () => {
    if (!user) return;
    if (!window.confirm('Sincronizar os 21 produtos oficiais, 7 métodos de pagamento e configurações padrão no Firestore?')) {
      return;
    }
    setSeeding(true);
    try {
      await seedInitialStoreData(actor);
      await refreshStoreData();
      pushToast({
        type: 'success',
        title: 'Base de dados sincronizada',
        description: 'Produtos, métodos de pagamento e configurações gravados.',
      });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Erro ao sincronizar base de dados',
        description: err instanceof Error ? err.message.slice(0, 140) : undefined,
      });
    } finally {
      setSeeding(false);
    }
  };

  const handleUpdateOrderStatus = async () => {
    if (!selectedOrder || !user) return;
    setUpdatingStatus(true);
    try {
      await updateOrderStatusAdmin({
        order: selectedOrder,
        newStatus: nextStatus,
        note: statusNote || `Estado atualizado para ${nextStatus} pelo administrador.`,
        actor,
      });
      pushToast({ type: 'success', title: `Estado atualizado: ${nextStatus}` });
      setSelectedOrder((prev) => (prev ? { ...prev, status: nextStatus } : null));
      const refreshedDetails = await fetchOrderDetails(selectedOrder.id);
      setOrderDetails(refreshedDetails);
      setStatusNote('');
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Erro ao atualizar encomenda',
        description: err instanceof Error ? err.message.slice(0, 120) : undefined,
      });
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleSaveRefund = async () => {
    if (!selectedOrder || !user) return;
    if (
      refundStatus === 'approved' &&
      !window.confirm(
        `Confirmar aprovação de reembolso de ${formatKz(refundAmount)} para ${selectedOrder.orderNumber}?`
      )
    ) {
      return;
    }
    setSavingRefund(true);
    try {
      await processOrderRefundAdmin({
        order: selectedOrder,
        refundStatus,
        refundAmountKz: refundAmount,
        refundNote,
        actor,
      });
      pushToast({ type: 'success', title: `Reembolso registado (${refundStatus})` });
      const refreshedDetails = await fetchOrderDetails(selectedOrder.id);
      setOrderDetails(refreshedDetails);
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Erro ao processar reembolso',
        description: err instanceof Error ? err.message.slice(0, 120) : undefined,
      });
    } finally {
      setSavingRefund(false);
    }
  };

  const handleReceiptVerify = async (
    receiptId: string,
    verificationStatus: 'Aprovado' | 'Rejeitado'
  ) => {
    if (!selectedOrder || !user) return;
    try {
      await updateReceiptVerificationAdmin({
        orderId: selectedOrder.id,
        receiptId,
        verificationStatus,
        actor,
      });
      pushToast({ type: 'success', title: `Comprovativo ${verificationStatus.toLowerCase()}` });
      const refreshedDetails = await fetchOrderDetails(selectedOrder.id);
      setOrderDetails(refreshedDetails);
    } catch {
      pushToast({ type: 'error', title: 'Erro ao atualizar estado do comprovativo' });
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct || !user) return;
    setSavingProduct(true);
    try {
      await saveProduct(
        {
          ...editingProduct,
          id: sanitizeId(editingProduct.id || `prod-${Date.now()}`),
        },
        actor,
        isNewProduct
      );
      setEditingProduct(null);
      pushToast({
        type: 'success',
        title: isNewProduct ? 'Produto criado' : 'Produto atualizado',
      });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Erro ao guardar produto',
        description: err instanceof Error ? err.message.slice(0, 120) : undefined,
      });
    } finally {
      setSavingProduct(false);
    }
  };

  const handleDeleteProduct = async (product: Product) => {
    if (!user) return;
    if (!window.confirm(`Eliminar definitivamente o produto "${product.name}"?`)) return;
    try {
      await removeProduct(product.id, product.name, actor);
      pushToast({ type: 'success', title: 'Produto eliminado' });
    } catch {
      pushToast({ type: 'error', title: 'Erro ao eliminar produto' });
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSavingSettings(true);
    try {
      await saveStoreSettings(settingsDraft, actor);
      pushToast({ type: 'success', title: 'Controlo global atualizado em tempo real' });
    } catch {
      pushToast({ type: 'error', title: 'Erro ao guardar configurações' });
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSaveMethod = async (method: PaymentMethod) => {
    if (!user) return;
    setSavingMethodId(method.id);
    try {
      await savePaymentMethod(method, actor);
      pushToast({ type: 'success', title: `${method.name} guardado` });
    } catch {
      pushToast({ type: 'error', title: 'Erro ao guardar método de pagamento' });
    } finally {
      setSavingMethodId(null);
    }
  };

  const exportFinanceCsv = () => {
    const header = [
      'Numero',
      'Cliente',
      'Email',
      'Produtos',
      'Metodo',
      'Promo',
      'DescontoKz',
      'SubtotalKz',
      'TaxaKz',
      'TotalKz',
      'TotalUSD',
      'Estado',
      'ReembolsoEstado',
      'ReembolsoKz',
    ];
    const rows = orders.map((o) =>
      [
        o.orderNumber,
        o.customerName,
        o.customerEmail,
        o.itemsSummary,
        o.paymentMethodName,
        o.promoCode || '',
        o.discountKz || 0,
        o.subtotalKz,
        o.feeKz,
        o.totalKz,
        o.totalUsd,
        o.status,
        o.refundStatus || 'none',
        o.refundAmountKz || 0,
      ]
        .map(csvEscape)
        .join(',')
    );
    const blob = new Blob([[header.join(','), ...rows].join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `etc-recarga-financeiro-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!authReady) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center">
        <Loader2 className="w-7 h-7 animate-spin text-cyan-400 mx-auto" />
      </div>
    );
  }

  // Gate 1 & 2: Require both Firebase Admin RBAC AND valid 3-factor Master server session
  if (!user || !isAdmin || !masterSessionToken) {
    return (
      <section className="max-w-lg mx-auto px-4 py-16 text-center animate-view-in">
        <div className="rounded-2xl bg-[#071024] border border-cyan-400/25 p-8 space-y-5">
          <div className="w-12 h-12 rounded-2xl bg-cyan-500/15 text-cyan-300 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-bold text-white mb-2">
              {user && isAdmin
                ? 'Verificação Master de 3 fatores necessária'
                : 'Acesso restrito ao Painel Master'}
            </h1>
            <p className="text-sm text-slate-400 leading-relaxed">
              {user && isAdmin
                ? 'A tua conta Google de administrador está autenticada, mas precisas de validar a sessão segura do servidor com palavra-passe e código de acesso.'
                : `Área exclusiva protegida por validação de 3 fatores no servidor e RBAC no Firestore (${ADMIN_EMAIL}).`}
            </p>
          </div>
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('master-login')}
              className="btn-tactile h-11 px-6 rounded-xl bg-gradient-to-r from-electric-500 to-cyan-500 text-white text-sm font-semibold inline-flex items-center gap-2"
            >
              <ShieldCheck className="w-4 h-4" />
              Entrar como Administrador
            </button>
          )}
        </div>
      </section>
    );
  }

  const navItems: { id: MasterTab; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'overview', label: 'Visão Geral', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'users', label: 'Utilizadores', icon: <Users className="w-4 h-4" />, badge: users.length },
    { id: 'orders', label: 'Encomendas', icon: <Package className="w-4 h-4" />, badge: metrics.pendingCount || undefined },
    { id: 'finance', label: 'Financeiro', icon: <Wallet className="w-4 h-4" /> },
    { id: 'products', label: 'Produtos', icon: <Edit3 className="w-4 h-4" /> },
    { id: 'controls', label: 'Controlo Global', icon: <Settings2 className="w-4 h-4" /> },
    { id: 'announcements', label: 'Avisos & Promos', icon: <Megaphone className="w-4 h-4" /> },
    { id: 'sessions', label: 'Sessões & Admins', icon: <KeyRound className="w-4 h-4" /> },
    { id: 'errors', label: 'Erros & Segurança', icon: <AlertCircle className="w-4 h-4" />, badge: metrics.openErrors || undefined },
    { id: 'backup', label: 'Backup', icon: <HardDriveDownload className="w-4 h-4" /> },
  ];

  const productChangeLogs = logs.filter((l) => l.targetType === 'product');

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6 md:py-8 animate-view-in">
      <div className="flex flex-col lg:flex-row gap-6 items-start">
        {/* Mobile Sidebar Toggle */}
        <div className="w-full lg:hidden flex items-center justify-between gap-3 rounded-2xl bg-[#071024] border border-white/[0.08] p-3.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <ShieldCheck className="w-5 h-5 text-cyan-400 shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-bold text-white truncate">PAINEL MASTER</p>
              <p className="text-[11px] text-cyan-300 truncate">{user.email}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen((o) => !o)}
            className="h-9 px-3 rounded-lg bg-white/[0.07] text-white inline-flex items-center gap-1.5 text-xs font-medium"
          >
            {sidebarOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            Menu
          </button>
        </div>

        {/* Luxury Sidebar */}
        <aside
          className={`${
            sidebarOpen ? 'block' : 'hidden'
          } lg:block w-full lg:w-64 shrink-0 rounded-2xl bg-[#071024] border border-white/[0.09] p-4 space-y-4 lg:sticky lg:top-20`}
        >
          <div className="hidden lg:block pb-3 border-b border-white/[0.07]">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-cyan-300 inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5" />
              Painel Master
            </p>
            <p className="text-xs text-slate-300 mt-1 truncate">{user.email}</p>
            <p className="text-[10px] text-slate-500 mt-0.5">
              {isPrimaryAdmin ? 'Administrador Principal' : 'Administrador Secundário'}
              {masterSession ? ` · Sessão ${masterSession.id.slice(0, 6)}` : ''}
            </p>
          </div>

          <nav className="space-y-1">
            {navItems.map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setTab(item.id);
                    setSidebarOpen(false);
                  }}
                  className={`w-full h-10 px-3 rounded-xl text-xs font-medium flex items-center justify-between gap-2 transition-colors ${
                    active
                      ? 'bg-gradient-to-r from-electric-500/25 to-cyan-500/15 border border-cyan-400/35 text-cyan-200'
                      : 'text-slate-300 hover:text-white hover:bg-white/[0.05] border border-transparent'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5">
                    {item.icon}
                    <span>{item.label}</span>
                  </span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span className="font-mono tabular-nums text-[10px] px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-200">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="pt-3 border-t border-white/[0.07] space-y-2">
            <button
              type="button"
              disabled={seeding}
              onClick={() => void handleSeedDatabase()}
              className="w-full h-9 px-3 rounded-lg bg-cyan-500/12 hover:bg-cyan-500/22 border border-cyan-400/25 text-cyan-200 text-xs font-medium inline-flex items-center justify-center gap-1.5"
            >
              {seeding ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Database className="w-3.5 h-3.5" />}
              {catalogSyncedWithDb ? 'Re-sincronizar catálogo' : 'Gravar catálogo'}
            </button>
            <button
              type="button"
              onClick={() => {
                void logoutMaster();
                onNavigate?.('home');
              }}
              className="w-full h-9 px-3 rounded-lg bg-white/[0.05] hover:bg-rose-500/15 text-slate-300 hover:text-rose-200 text-xs font-medium inline-flex items-center justify-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" />
              Encerrar sessão Master
            </button>
          </div>
        </aside>

        {/* Main Content Area */}
        <div className="flex-1 min-w-0 w-full space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
                {navItems.find((n) => n.id === tab)?.label || 'Visão Geral'}
              </h1>
              <p className="text-xs text-slate-400 mt-0.5 inline-flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5 text-emerald-400" />
                Sincronização em tempo real ativa · Kwanza (Kz)
              </p>
            </div>
            <button
              type="button"
              onClick={() => void refreshStoreData()}
              className="btn-tactile h-9 px-3.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.1] text-white text-xs font-medium inline-flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Atualizar catálogo
            </button>
          </div>

          {/* 1. OVERVIEW */}
          {tab === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <KpiCard label="Total utilizadores" value={`${metrics.totalUsers}`} sub={`${metrics.activeUsers} ativos · ${metrics.inactiveUsers} restritos/inativos`} accent="text-cyan-300" />
                <KpiCard label="Volume movimentado" value={formatKz(metrics.totalVolumeKz)} sub={`${metrics.totalOrders} encomendas registadas`} accent="text-white" />
                <KpiCard label="Pagamentos confirmados" value={formatKz(metrics.confirmedRevenueKz)} sub={`${metrics.confirmedCount} confirmadas · ${metrics.deliveredCount} entregues`} accent="text-emerald-300" />
                <KpiCard label="Pendentes / Recusados" value={`${metrics.pendingCount} / ${metrics.rejectedCount}`} sub={`Taxas: ${formatKz(metrics.feesKz)}`} accent="text-amber-300" />
                <KpiCard label="Receita líquida (taxas + comiss.)" value={formatKz(metrics.feesKz + metrics.commissionsKz)} sub={`Comissão: ${settings.platformCommissionPercent ?? 0}%`} accent="text-sky-300" />
                <KpiCard label="Produtos disponíveis" value={`${metrics.availableProducts}`} sub={`${metrics.outOfStockProducts} esgotado(s) · ${products.length} total`} accent="text-cyan-200" />
                <KpiCard label="Reembolsos aprovados" value={formatKz(metrics.refundsApprovedKz)} sub="Registados em auditoria" accent="text-rose-300" />
                <KpiCard label="Erros em aberto" value={`${metrics.openErrors}`} sub={`${logs.length} registos de auditoria`} accent={metrics.openErrors > 0 ? 'text-amber-300' : 'text-emerald-300'} />
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                {/* Live 7-day SVG Revenue Chart */}
                <div className="rounded-2xl bg-[#071024] border border-white/[0.08] p-6">
                  <h2 className="font-display text-base font-bold text-white mb-4">
                    Volume últimos 7 dias (Kz)
                  </h2>
                  <svg viewBox="0 0 420 180" className="w-full h-44" role="img" aria-label="Gráfico de volume dos últimos 7 dias">
                    {revenueByDay.map((d, i) => {
                      const barW = 36;
                      const gap = 22;
                      const x = 18 + i * (barW + gap);
                      const barH = Math.max(4, Math.round((d.value / maxDayVal) * 120));
                      const y = 140 - barH;
                      return (
                        <g key={d.key}>
                          <rect x={x} y={20} width={barW} height={120} rx={8} fill="#0b1733" />
                          <rect x={x} y={y} width={barW} height={barH} rx={8} fill="url(#etcBarGrad)" />
                          <text x={x + barW / 2} y={160} textAnchor="middle" fill="#94a3b8" fontSize="10" fontFamily="monospace">
                            {d.label}
                          </text>
                        </g>
                      );
                    })}
                    <defs>
                      <linearGradient id="etcBarGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#22d3ee" />
                        <stop offset="100%" stopColor="#2563eb" />
                      </linearGradient>
                    </defs>
                  </svg>
                </div>

                {/* Status distribution */}
                <div className="rounded-2xl bg-[#071024] border border-white/[0.08] p-6 space-y-3">
                  <h2 className="font-display text-base font-bold text-white mb-2">
                    Distribuição por estado
                  </h2>
                  {statusDistribution.map((row) => (
                    <div key={row.status} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-300">{row.status}</span>
                        <span className="font-mono tabular-nums text-white">
                          {row.count} ({row.pct}%)
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-[#040915] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-electric-500 to-cyan-400 transition-all duration-300"
                          style={{ width: `${row.pct}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Recent Activity */}
              <div className="rounded-2xl bg-[#071024] border border-white/[0.08] p-5 space-y-3">
                <h2 className="font-display text-base font-bold text-white">Atividade recente</h2>
                {logs.length === 0 ? (
                  <p className="text-xs text-slate-400">Sem registos de atividade ainda.</p>
                ) : (
                  <div className="divide-y divide-white/[0.06] text-xs">
                    {logs.slice(0, 6).map((log) => (
                      <div key={log.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="text-cyan-300 font-medium">{log.action}</span>
                          <span className="text-slate-400 ml-2">{log.details}</span>
                        </div>
                        <span className="font-mono text-slate-500 text-[11px]">
                          {formatDateTimePt(log.createdAt)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 2. USERS */}
          {tab === 'users' && (
            <UsersPanel
              users={users}
              orders={orders}
              actor={actor}
              onInspectOrder={(o) => void openOrder(o)}
              pushToast={pushToast}
            />
          )}

          {/* 3. ORDERS */}
          {tab === 'orders' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as 'all' | OrderStatus)}
                  className="h-10 px-3 rounded-xl bg-[#071024] border border-white/[0.12] text-sm text-white"
                >
                  <option value="all">Todos os estados ({orders.length})</option>
                  {ORDER_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={exportFinanceCsv}
                  disabled={orders.length === 0}
                  className="btn-tactile h-9 px-3.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.1] disabled:opacity-40 text-xs font-medium text-white inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  Exportar CSV
                </button>
              </div>

              <div className="rounded-2xl bg-[#071024] border border-white/[0.08] overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-white/[0.08] text-xs text-slate-400 bg-[#050c1d]">
                        <th className="py-3 px-4 font-medium">Encomenda</th>
                        <th className="py-3 px-4 font-medium">Cliente</th>
                        <th className="py-3 px-4 font-medium">Pagamento</th>
                        <th className="py-3 px-4 font-medium text-right">Total</th>
                        <th className="py-3 px-4 font-medium">Estado</th>
                        <th className="py-3 px-4 font-medium text-right">Ação</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06]">
                      {filteredOrders.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-12 text-center text-slate-400 text-xs">
                            Nenhuma encomenda encontrada.
                          </td>
                        </tr>
                      ) : (
                        filteredOrders.map((order) => (
                          <tr key={order.id} className="hover:bg-white/[0.02]">
                            <td className="py-3 px-4 font-mono tabular-nums text-xs font-semibold text-white whitespace-nowrap">
                              {order.orderNumber}
                              {order.promoCode && (
                                <span className="block text-[10px] text-emerald-300">
                                  Cupão: {order.promoCode}
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4 text-xs">
                              <div className="font-medium text-white">{order.customerName}</div>
                              <div className="text-slate-500">{order.customerEmail}</div>
                            </td>
                            <td className="py-3 px-4 text-xs text-slate-300 whitespace-nowrap">
                              {order.paymentMethodName}
                            </td>
                            <td className="py-3 px-4 font-mono tabular-nums text-xs font-bold text-cyan-300 text-right whitespace-nowrap">
                              {formatKz(order.totalKz)}
                            </td>
                            <td className={`py-3 px-4 text-xs font-medium whitespace-nowrap ${STATUS_META[order.status].color}`}>
                              {order.status}
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => void openOrder(order)}
                                className="h-8 px-3 rounded-lg bg-electric-500/20 hover:bg-electric-500/35 text-cyan-200 text-xs font-medium"
                              >
                                Gerir
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 4. FINANCE & REFUNDS */}
          {tab === 'finance' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <KpiCard label="Volume bruto" value={formatKz(metrics.totalVolumeKz)} accent="text-white" />
                <KpiCard label="Confirmado" value={formatKz(metrics.confirmedRevenueKz)} accent="text-emerald-300" />
                <KpiCard label="Taxas + Comissões" value={formatKz(metrics.feesKz + metrics.commissionsKz)} accent="text-amber-300" />
                <KpiCard label="Reembolsado" value={formatKz(metrics.refundsApprovedKz)} accent="text-rose-300" />
              </div>

              <div className="rounded-2xl bg-[#071024] border border-white/[0.08] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-lg font-bold text-white">
                      Transações e reembolsos
                    </h2>
                    <p className="text-xs text-slate-400">
                      Nenhum pagamento é validado automaticamente pelo navegador. Confirma sempre o extrato real do provedor antes de alterar o estado.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={exportFinanceCsv}
                    className="btn-tactile h-9 px-3.5 rounded-lg bg-electric-500/20 hover:bg-electric-500/35 text-cyan-200 text-xs font-medium inline-flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Exportar relatório CSV
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-white/[0.08] text-slate-400 bg-[#050c1d]">
                        <th className="py-3 px-4 font-medium">Referência</th>
                        <th className="py-3 px-4 font-medium">Método</th>
                        <th className="py-3 px-4 font-medium text-right">Subtotal</th>
                        <th className="py-3 px-4 font-medium text-right">Taxa</th>
                        <th className="py-3 px-4 font-medium text-right">Total</th>
                        <th className="py-3 px-4 font-medium">Reembolso</th>
                        <th className="py-3 px-4 font-medium text-right">Gerir</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06]">
                      {orders.map((o) => (
                        <tr key={o.id} className="hover:bg-white/[0.02]">
                          <td className="py-3 px-4 font-mono text-white font-semibold">{o.orderNumber}</td>
                          <td className="py-3 px-4 text-slate-300">{o.paymentMethodName}</td>
                          <td className="py-3 px-4 font-mono tabular-nums text-slate-300 text-right">{formatKz(o.subtotalKz)}</td>
                          <td className="py-3 px-4 font-mono tabular-nums text-amber-300 text-right">{formatKz(o.feeKz)}</td>
                          <td className="py-3 px-4 font-mono tabular-nums text-cyan-300 font-bold text-right">{formatKz(o.totalKz)}</td>
                          <td className="py-3 px-4 text-slate-300">
                            {o.refundStatus === 'approved'
                              ? `Aprovado (${formatKz(o.refundAmountKz || 0)})`
                              : o.refundStatus === 'requested'
                                ? 'Solicitado'
                                : o.refundStatus === 'rejected'
                                  ? 'Rejeitado'
                                  : '—'}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => void openOrder(o)}
                              className="px-2.5 py-1 rounded bg-white/[0.07] hover:bg-white/[0.15] text-white"
                            >
                              Detalhes
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 5. PRODUCTS */}
          {tab === 'products' && (
            <div className="space-y-6">
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setIsNewProduct(true);
                    setEditingProduct({
                      id: `prod-${Date.now().toString(36)}`,
                      category: 'free-fire',
                      name: '',
                      amountLabel: '',
                      priceKz: 1000,
                      imageUrl: MEDIA_ASSETS.freeFire,
                      description: '',
                      available: true,
                      active: true,
                      featured: false,
                      popular: false,
                      sortOrder: products.length + 1,
                    });
                  }}
                  className="btn-tactile h-10 px-4 rounded-xl bg-electric-500 hover:bg-electric-400 text-white text-sm font-semibold inline-flex items-center gap-2"
                >
                  <Plus className="w-4 h-4" />
                  Novo produto
                </button>
              </div>

              <div className="rounded-2xl bg-[#071024] border border-white/[0.08] overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-white/[0.08] text-xs text-slate-400 bg-[#050c1d]">
                        <th className="py-3 px-4 font-medium">Produto</th>
                        <th className="py-3 px-4 font-medium">Categoria</th>
                        <th className="py-3 px-4 font-medium text-right">Preço</th>
                        <th className="py-3 px-4 font-medium">Estado</th>
                        <th className="py-3 px-4 font-medium text-right">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06]">
                      {products.map((product) => (
                        <tr key={product.id} className="hover:bg-white/[0.02]">
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-3">
                              <img
                                src={product.imageUrl}
                                alt={product.name}
                                referrerPolicy="no-referrer"
                                className="w-10 h-10 rounded-lg object-cover bg-[#040915] shrink-0"
                              />
                              <div>
                                <p className="text-sm font-semibold text-white">{product.name}</p>
                                <p className="text-xs text-slate-400">{product.amountLabel}</p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-300">{product.category}</td>
                          <td className="py-3 px-4 font-mono tabular-nums text-sm font-bold text-cyan-300 text-right whitespace-nowrap">
                            {formatKz(product.priceKz)}
                          </td>
                          <td className="py-3 px-4 text-xs">
                            <span className={product.active ? 'text-emerald-300' : 'text-slate-500'}>
                              {product.active ? 'Ativo' : 'Oculto'}
                            </span>
                            <span className="text-slate-600 mx-1.5">·</span>
                            <span className={product.available ? 'text-cyan-300' : 'text-rose-300'}>
                              {product.available ? 'Disponível' : 'Esgotado'}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => {
                                setIsNewProduct(false);
                                setEditingProduct({ ...product });
                              }}
                              className="p-2 rounded-lg text-slate-300 hover:text-cyan-300 hover:bg-white/[0.06]"
                              aria-label={`Editar ${product.name}`}
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteProduct(product)}
                              className="p-2 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-white/[0.06]"
                              aria-label={`Eliminar ${product.name}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Product change history */}
              <div className="rounded-2xl bg-[#071024] border border-white/[0.08] p-5 space-y-2 text-xs">
                <h3 className="font-display text-sm font-bold text-white mb-2">
                  Histórico de alterações de produtos
                </h3>
                {productChangeLogs.length === 0 ? (
                  <p className="text-slate-400">Sem alterações registadas ainda.</p>
                ) : (
                  productChangeLogs.slice(0, 12).map((l) => (
                    <div key={l.id} className="flex flex-wrap justify-between gap-2 py-1.5 border-b border-white/[0.05] last:border-0">
                      <span className="text-slate-300">
                        <strong className="text-cyan-300">{l.action}:</strong> {l.details}
                      </span>
                      <span className="font-mono text-slate-500">{formatDateTimePt(l.createdAt)}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* 6. GLOBAL CONTROLS */}
          {tab === 'controls' && (
            <div className="space-y-6">
              <form
                onSubmit={handleSaveSettings}
                className="rounded-2xl bg-[#071024] border border-white/[0.08] p-6 space-y-5"
              >
                <h2 className="font-display text-lg font-bold text-white">
                  Serviços globais, comissões e câmbio
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <ToggleCard
                    label="Modo de manutenção"
                    description="Bloqueia compras para clientes comuns."
                    checked={Boolean(settingsDraft.maintenanceMode)}
                    onChange={(v) => setSettingsDraft((s) => ({ ...s, maintenanceMode: v }))}
                  />
                  <ToggleCard
                    label="Checkout ativo"
                    description="Permite criar novas encomendas."
                    checked={settingsDraft.checkoutEnabled !== false}
                    onChange={(v) => setSettingsDraft((s) => ({ ...s, checkoutEnabled: v }))}
                  />
                  <ToggleCard
                    label="Novos registos"
                    description="Permite criar novas contas."
                    checked={settingsDraft.registrationsEnabled !== false}
                    onChange={(v) => setSettingsDraft((s) => ({ ...s, registrationsEnabled: v }))}
                  />
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    Aviso global no topo da plataforma (opcional)
                  </label>
                  <input
                    type="text"
                    value={settingsDraft.globalNoticeText || ''}
                    maxLength={400}
                    onChange={(e) => setSettingsDraft((s) => ({ ...s, globalNoticeText: e.target.value }))}
                    placeholder="Ex: Entregas expressas ativas hoje até às 23h!"
                    className="w-full h-10 px-3 rounded-lg bg-[#040915] border border-white/[0.12] text-sm text-white"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4">
                  <NumberInput
                    label="PayPay (%)"
                    value={settingsDraft.paypayFeePercent}
                    onChange={(v) => setSettingsDraft((s) => ({ ...s, paypayFeePercent: v }))}
                  />
                  <NumberInput
                    label="Afrimoney (%)"
                    value={settingsDraft.afrimoneyFeePercent}
                    onChange={(v) => setSettingsDraft((s) => ({ ...s, afrimoneyFeePercent: v }))}
                  />
                  <NumberInput
                    label="Unitel Money (%)"
                    value={settingsDraft.unitelFeePercent}
                    onChange={(v) => setSettingsDraft((s) => ({ ...s, unitelFeePercent: v }))}
                  />
                  <NumberInput
                    label="Comissão (%)"
                    value={settingsDraft.platformCommissionPercent ?? 0}
                    onChange={(v) => setSettingsDraft((s) => ({ ...s, platformCommissionPercent: v }))}
                  />
                  <NumberInput
                    label="Mastercard (Kz/USD)"
                    value={settingsDraft.mastercardRateKz}
                    onChange={(v) => setSettingsDraft((s) => ({ ...s, mastercardRateKz: v }))}
                  />
                  <NumberInput
                    label="Visa (Kz/USD)"
                    value={settingsDraft.visaRateKz}
                    onChange={(v) => setSettingsDraft((s) => ({ ...s, visaRateKz: v }))}
                  />
                </div>

                <button
                  type="submit"
                  disabled={savingSettings}
                  className="btn-tactile h-10 px-5 rounded-xl bg-electric-500 hover:bg-electric-400 text-white text-sm font-semibold inline-flex items-center gap-2"
                >
                  {savingSettings ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  Guardar configurações globais
                </button>
              </form>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {methodsDraft.map((method, idx) => (
                  <div
                    key={method.id}
                    className="rounded-2xl bg-[#071024] border border-white/[0.08] p-5 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-white">{method.name}</h3>
                      <label className="inline-flex items-center gap-2 text-xs text-slate-300">
                        <input
                          type="checkbox"
                          checked={method.enabled}
                          onChange={(e) =>
                            setMethodsDraft((list) =>
                              list.map((m, i) =>
                                i === idx ? { ...m, enabled: e.target.checked } : m
                              )
                            )
                          }
                        />
                        Ativo
                      </label>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                      <input
                        type="text"
                        value={method.number}
                        placeholder="Número"
                        onChange={(e) =>
                          setMethodsDraft((list) =>
                            list.map((m, i) => (i === idx ? { ...m, number: e.target.value } : m))
                          )
                        }
                        className="h-9 px-3 rounded-lg bg-[#040915] border border-white/[0.12] text-white"
                      />
                      <input
                        type="text"
                        value={method.reference}
                        placeholder="Referência"
                        onChange={(e) =>
                          setMethodsDraft((list) =>
                            list.map((m, i) =>
                              i === idx ? { ...m, reference: e.target.value } : m
                            )
                          )
                        }
                        className="h-9 px-3 rounded-lg bg-[#040915] border border-white/[0.12] text-white"
                      />
                      <input
                        type="text"
                        value={method.holder}
                        placeholder="Titular"
                        onChange={(e) =>
                          setMethodsDraft((list) =>
                            list.map((m, i) => (i === idx ? { ...m, holder: e.target.value } : m))
                          )
                        }
                        className="h-9 px-3 rounded-lg bg-[#040915] border border-white/[0.12] text-white"
                      />
                      <input
                        type="number"
                        min={0}
                        max={50}
                        step="0.5"
                        value={method.feePercent}
                        placeholder="Taxa %"
                        onChange={(e) =>
                          setMethodsDraft((list) =>
                            list.map((m, i) =>
                              i === idx ? { ...m, feePercent: Number(e.target.value) || 0 } : m
                            )
                          )
                        }
                        className="h-9 px-3 rounded-lg bg-[#040915] border border-white/[0.12] text-white font-mono tabular-nums"
                      />
                    </div>
                    <textarea
                      rows={2}
                      value={method.instructions}
                      onChange={(e) =>
                        setMethodsDraft((list) =>
                          list.map((m, i) =>
                            i === idx ? { ...m, instructions: e.target.value } : m
                          )
                        )
                      }
                      className="w-full p-2.5 rounded-lg bg-[#040915] border border-white/[0.12] text-xs text-white"
                    />
                    <button
                      type="button"
                      disabled={savingMethodId === method.id}
                      onClick={() => void handleSaveMethod(method)}
                      className="btn-tactile h-9 px-4 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-xs font-medium text-white inline-flex items-center gap-1.5"
                    >
                      {savingMethodId === method.id && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      Guardar método
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 7. ANNOUNCEMENTS & PROMOS */}
          {tab === 'announcements' && (
            <AnnouncementsPromosPanel
              announcements={announcements}
              promotions={promotions}
              actor={actor}
              pushToast={pushToast}
            />
          )}

          {/* 8. SESSIONS & ADMINS */}
          {tab === 'sessions' && (
            <SessionsAdminsPanel
              adminRoles={adminRoles}
              users={users}
              isPrimaryAdmin={isPrimaryAdmin}
              actor={actor}
              pushToast={pushToast}
            />
          )}

          {/* 9. ERRORS & SECURITY */}
          {tab === 'errors' && (
            <ErrorsLogsPanel systemErrors={systemErrors} logs={logs} pushToast={pushToast} />
          )}

          {/* 10. BACKUP & RECOVERY */}
          {tab === 'backup' && <BackupRecoveryPanel actor={actor} pushToast={pushToast} />}
        </div>
      </div>

      {/* Order Detail & Refund Modal */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#02050d]/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-2xl max-h-[92vh] flex flex-col rounded-2xl bg-[#071024] border border-white/[0.12] overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.08]">
              <div>
                <p className="text-xs text-cyan-300">
                  {selectedOrder.customerName} · {selectedOrder.customerEmail}
                </p>
                <h3 className="font-display text-lg font-bold text-white font-mono tabular-nums">
                  {selectedOrder.orderNumber}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="p-2 rounded-lg text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto p-5 space-y-5 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-xl bg-[#040915] p-4 border border-white/[0.08]">
                <div>
                  <span className="text-slate-500">Subtotal</span>
                  <p className="font-mono tabular-nums text-white mt-0.5">{formatKz(selectedOrder.subtotalKz)}</p>
                </div>
                <div>
                  <span className="text-slate-500">Taxa</span>
                  <p className="font-mono tabular-nums text-amber-300 mt-0.5">{formatKz(selectedOrder.feeKz)}</p>
                </div>
                <div>
                  <span className="text-slate-500">Total</span>
                  <p className="font-mono tabular-nums text-cyan-300 font-bold mt-0.5">{formatKz(selectedOrder.totalKz)}</p>
                </div>
                <div>
                  <span className="text-slate-500">Método</span>
                  <p className="text-white mt-0.5">{selectedOrder.paymentMethodName}</p>
                </div>
              </div>

              {orderDetails?.items && (
                <div>
                  <h4 className="font-semibold text-slate-200 mb-2">Itens e IDs do jogador</h4>
                  <div className="space-y-2">
                    {orderDetails.items.map((item, i) => (
                      <div key={item.id || i} className="rounded-lg bg-[#0b1733] p-3 flex justify-between gap-2">
                        <div>
                          <p className="text-white font-medium">{item.quantity}x {item.productName}</p>
                          <p className="text-slate-400 mt-0.5">
                            {item.playerId && `ID: ${item.playerId} · `}
                            Nick/User: {item.nicknameOrUsername}
                            {item.extraAccountId && ` · Extra ID: ${item.extraAccountId}`}
                          </p>
                        </div>
                        <span className="font-mono tabular-nums text-cyan-300">{formatKz(item.lineTotalKz)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {orderDetails?.receipts && orderDetails.receipts.length > 0 && (
                <div>
                  <h4 className="font-semibold text-slate-200 mb-2">Comprovativos anexados</h4>
                  <div className="space-y-2">
                    {orderDetails.receipts.map((rec) => (
                      <div key={rec.id} className="rounded-lg bg-[#0b1733] p-3 flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-2 text-white">
                          <FileText className="w-4 h-4 text-cyan-400" />
                          {rec.fileName} ({formatFileSize(rec.sizeBytes)})
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setPreviewReceipt(rec)}
                            className="px-2.5 py-1 rounded bg-cyan-500/20 text-cyan-200 hover:bg-cyan-500/35 inline-flex items-center gap-1"
                          >
                            <Eye className="w-3 h-3" />
                            Ver
                          </button>
                          <button
                            type="button"
                            onClick={() => rec.id && void handleReceiptVerify(rec.id, 'Aprovado')}
                            className="px-2.5 py-1 rounded bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/35"
                          >
                            Aprovar
                          </button>
                          <button
                            type="button"
                            onClick={() => rec.id && void handleReceiptVerify(rec.id, 'Rejeitado')}
                            className="px-2.5 py-1 rounded bg-rose-500/20 text-rose-200 hover:bg-rose-500/35"
                          >
                            Rejeitar
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="rounded-xl bg-[#040915] border border-white/[0.08] p-4 space-y-3">
                <h4 className="font-semibold text-white">Atualizar estado da encomenda</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <select
                    value={nextStatus}
                    onChange={(e) => setNextStatus(e.target.value as OrderStatus)}
                    className="h-10 px-3 rounded-lg bg-[#071024] border border-white/[0.12] text-white"
                  >
                    {ORDER_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={statusNote}
                    onChange={(e) => setStatusNote(e.target.value)}
                    placeholder="Nota interna ou para o cliente..."
                    className="h-10 px-3 rounded-lg bg-[#071024] border border-white/[0.12] text-white"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={updatingStatus}
                    onClick={() => void handleUpdateOrderStatus()}
                    className="btn-tactile h-10 px-5 rounded-lg bg-electric-500 hover:bg-electric-400 text-white font-semibold inline-flex items-center gap-2"
                  >
                    {updatingStatus && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Guardar novo estado
                  </button>
                  <a
                    href={buildWhatsAppOrderUrl(selectedOrder, settings.whatsappNumber)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-tactile h-10 px-4 rounded-lg bg-emerald-600/90 hover:bg-emerald-500 text-white font-medium inline-flex items-center gap-1.5"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    Abrir WhatsApp
                  </a>
                </div>
              </div>

              {/* Refund Management */}
              <div className="rounded-xl bg-[#040915] border border-rose-400/20 p-4 space-y-3">
                <h4 className="font-semibold text-white">Gestão de reembolso (com auditoria)</h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <select
                    value={refundStatus}
                    onChange={(e) =>
                      setRefundStatus(e.target.value as 'requested' | 'approved' | 'rejected')
                    }
                    className="h-9 px-3 rounded-lg bg-[#071024] border border-white/[0.12] text-white"
                  >
                    <option value="requested">Solicitado</option>
                    <option value="approved">Aprovado</option>
                    <option value="rejected">Rejeitado</option>
                  </select>
                  <input
                    type="number"
                    min={0}
                    max={selectedOrder.totalKz}
                    value={refundAmount}
                    onChange={(e) => setRefundAmount(Number(e.target.value) || 0)}
                    className="h-9 px-3 rounded-lg bg-[#071024] border border-white/[0.12] text-white font-mono tabular-nums"
                  />
                  <input
                    type="text"
                    value={refundNote}
                    onChange={(e) => setRefundNote(e.target.value)}
                    placeholder="Motivo / referência..."
                    className="h-9 px-3 rounded-lg bg-[#071024] border border-white/[0.12] text-white"
                  />
                </div>
                <button
                  type="button"
                  disabled={savingRefund}
                  onClick={() => void handleSaveRefund()}
                  className="btn-tactile h-9 px-4 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/30 text-rose-200 font-semibold inline-flex items-center gap-1.5"
                >
                  {savingRefund && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Registar reembolso
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Product Editor Modal */}
      {editingProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#02050d]/80 backdrop-blur-sm p-4">
          <form
            onSubmit={handleSaveProduct}
            className="w-full max-w-lg rounded-2xl bg-[#071024] border border-white/[0.12] p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-white">
                {isNewProduct ? 'Novo produto' : 'Editar produto'}
              </h3>
              <button type="button" onClick={() => setEditingProduct(null)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="text-slate-400 block mb-1">Categoria</label>
                <select
                  value={editingProduct.category}
                  onChange={(e) =>
                    setEditingProduct((p) =>
                      p ? { ...p, category: e.target.value as GameCategory } : p
                    )
                  }
                  className="w-full h-10 px-3 rounded-lg bg-[#040915] border border-white/[0.12] text-white"
                >
                  <option value="free-fire">Free Fire</option>
                  <option value="roblox">Roblox</option>
                  <option value="dream-league-soccer">Dream League Soccer</option>
                </select>
              </div>
              <div>
                <label className="text-slate-400 block mb-1">Preço (Kz)</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={editingProduct.priceKz}
                  onChange={(e) =>
                    setEditingProduct((p) =>
                      p ? { ...p, priceKz: Number(e.target.value) || 0 } : p
                    )
                  }
                  className="w-full h-10 px-3 rounded-lg bg-[#040915] border border-white/[0.12] text-white font-mono tabular-nums"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="text-slate-400 block mb-1">Nome do produto</label>
                <input
                  type="text"
                  required
                  value={editingProduct.name}
                  onChange={(e) =>
                    setEditingProduct((p) => (p ? { ...p, name: e.target.value } : p))
                  }
                  className="w-full h-10 px-3 rounded-lg bg-[#040915] border border-white/[0.12] text-white"
                />
              </div>
              <div>
                <label className="text-slate-400 block mb-1">Quantidade / Rótulo</label>
                <input
                  type="text"
                  required
                  value={editingProduct.amountLabel}
                  onChange={(e) =>
                    setEditingProduct((p) => (p ? { ...p, amountLabel: e.target.value } : p))
                  }
                  className="w-full h-10 px-3 rounded-lg bg-[#040915] border border-white/[0.12] text-white"
                />
              </div>
              <div>
                <label className="text-slate-400 block mb-1">Ordem</label>
                <input
                  type="number"
                  min={0}
                  value={editingProduct.sortOrder}
                  onChange={(e) =>
                    setEditingProduct((p) =>
                      p ? { ...p, sortOrder: Number(e.target.value) || 0 } : p
                    )
                  }
                  className="w-full h-10 px-3 rounded-lg bg-[#040915] border border-white/[0.12] text-white font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="text-slate-400 block mb-1">URL da imagem</label>
                <input
                  type="text"
                  required
                  value={editingProduct.imageUrl}
                  onChange={(e) =>
                    setEditingProduct((p) => (p ? { ...p, imageUrl: e.target.value } : p))
                  }
                  className="w-full h-10 px-3 rounded-lg bg-[#040915] border border-white/[0.12] text-white"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="text-slate-400 block mb-1">Descrição</label>
                <textarea
                  rows={2}
                  value={editingProduct.description}
                  onChange={(e) =>
                    setEditingProduct((p) => (p ? { ...p, description: e.target.value } : p))
                  }
                  className="w-full p-2.5 rounded-lg bg-[#040915] border border-white/[0.12] text-white"
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-4 text-xs text-slate-300">
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={editingProduct.available}
                  onChange={(e) =>
                    setEditingProduct((p) => (p ? { ...p, available: e.target.checked } : p))
                  }
                />
                Disponível
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={editingProduct.active}
                  onChange={(e) =>
                    setEditingProduct((p) => (p ? { ...p, active: e.target.checked } : p))
                  }
                />
                Ativo na loja
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={editingProduct.featured}
                  onChange={(e) =>
                    setEditingProduct((p) => (p ? { ...p, featured: e.target.checked } : p))
                  }
                />
                Destaque
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={editingProduct.popular}
                  onChange={(e) =>
                    setEditingProduct((p) => (p ? { ...p, popular: e.target.checked } : p))
                  }
                />
                Popular
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingProduct(null)}
                className="h-10 px-4 rounded-xl bg-white/[0.06] text-xs text-slate-300 hover:text-white"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingProduct}
                className="btn-tactile h-10 px-5 rounded-xl bg-electric-500 hover:bg-electric-400 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                {savingProduct && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Guardar produto
              </button>
            </div>
          </form>
        </div>
      )}

      {selectedOrder && (
        <ReceiptPreviewModal
          orderId={selectedOrder.id}
          receipt={previewReceipt}
          onClose={() => setPreviewReceipt(null)}
        />
      )}
    </div>
  );
}

function KpiCard({
  label,
  value,
  sub,
  accent,
}: {
  label: string;
  value: string;
  sub?: string;
  accent: string;
}) {
  return (
    <div className="rounded-2xl bg-[#071024] border border-white/[0.08] p-5">
      <p className="text-xs text-slate-400">{label}</p>
      <p className={`font-mono tabular-nums text-xl sm:text-2xl font-bold mt-2 ${accent}`}>
        {value}
      </p>
      {sub && <p className="text-[11px] text-slate-500 mt-1">{sub}</p>}
    </div>
  );
}

function ToggleCard({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <label className="rounded-xl bg-[#040915] border border-white/[0.08] p-3.5 flex items-start justify-between gap-3 cursor-pointer">
      <div>
        <p className="font-semibold text-white">{label}</p>
        <p className="text-[11px] text-slate-400 mt-0.5">{description}</p>
      </div>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-1 w-4 h-4 accent-cyan-400"
      />
    </label>
  );
}

function NumberInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (val: number) => void;
}) {
  return (
    <div>
      <label className="block text-[11px] text-slate-400 mb-1">{label}</label>
      <input
        type="number"
        step="0.5"
        min={0}
        value={value}
        onChange={(e) => onChange(Number(e.target.value) || 0)}
        className="w-full h-10 px-3 rounded-lg bg-[#040915] border border-white/[0.12] text-sm text-white font-mono tabular-nums"
      />
    </div>
  );
}
