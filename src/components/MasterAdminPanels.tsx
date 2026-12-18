import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  Download,
  History,
  KeyRound,
  Loader2,
  Megaphone,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Tag,
  Trash2,
  Upload,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { ADMIN_EMAIL, STATUS_META } from '../lib/constants';
import {
  addSecondaryAdmin,
  deleteAnnouncement,
  deletePromoCode,
  deleteSystemError,
  exportFullBackupData,
  FullBackupPayload,
  removeSecondaryAdmin,
  resolveSystemError,
  restoreCatalogFromBackup,
  saveAnnouncement,
  savePromoCode,
  updateUserAdmin,
} from '../lib/firestoreService';
import { formatDateTimePt, formatKz, sanitizeId } from '../lib/formatters';
import {
  AccountStatus,
  AdminLogRecord,
  AdminRoleRecord,
  AnnouncementRecord,
  MasterSessionInfo,
  OrderRecord,
  PromoCodeRecord,
  SystemErrorRecord,
  ToastMessage,
  UserProfile,
} from '../types';

type PushToastFn = (t: Omit<ToastMessage, 'id'>) => void;

const ACCOUNT_STATUS_META: Record<AccountStatus, { label: string; color: string }> = {
  active: { label: 'Ativa', color: 'text-emerald-300' },
  inactive: { label: 'Inativa', color: 'text-slate-400' },
  suspended: { label: 'Suspensa', color: 'text-amber-300' },
  blocked: { label: 'Bloqueada', color: 'text-rose-300' },
};

/* ==================== 1. USERS PANEL ==================== */

export function UsersPanel({
  users,
  orders,
  actor,
  onInspectOrder,
  pushToast,
}: {
  users: UserProfile[];
  orders: OrderRecord[];
  actor: { uid: string; email: string };
  onInspectOrder: (order: OrderRecord) => void;
  pushToast: PushToastFn;
}) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | AccountStatus>('all');
  const [selectedUser, setSelectedUser] = useState<UserProfile | null>(null);
  const [draftStatus, setDraftStatus] = useState<AccountStatus>('active');
  const [draftReason, setDraftReason] = useState('');
  const [saving, setSaving] = useState(false);

  const ordersByUser = useMemo(() => {
    const map = new Map<string, OrderRecord[]>();
    for (const o of orders) {
      const list = map.get(o.userId) || [];
      list.push(o);
      map.set(o.userId, list);
    }
    return map;
  }, [orders]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      const st = u.accountStatus || 'active';
      if (statusFilter !== 'all' && st !== statusFilter) return false;
      if (!q) return true;
      return (
        (u.displayName || '').toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q)
      );
    });
  }, [users, search, statusFilter]);

  const openUser = (u: UserProfile) => {
    setSelectedUser(u);
    setDraftStatus(u.accountStatus || 'active');
    setDraftReason(u.suspensionReason || '');
  };

  const handleSaveStatus = async () => {
    if (!selectedUser) return;
    if (selectedUser.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase()) {
      pushToast({
        type: 'error',
        title: 'Ação bloqueada',
        description: 'A conta do administrador principal não pode ser suspensa ou bloqueada.',
      });
      return;
    }
    setSaving(true);
    try {
      await updateUserAdmin({
        targetUser: selectedUser,
        accountStatus: draftStatus,
        suspensionReason: draftReason,
        actor,
      });
      setSelectedUser({ ...selectedUser, accountStatus: draftStatus, suspensionReason: draftReason });
      pushToast({ type: 'success', title: `Estado atualizado para ${ACCOUNT_STATUS_META[draftStatus].label}` });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Erro ao atualizar utilizador',
        description: err instanceof Error ? err.message.slice(0, 120) : undefined,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Pesquisar por nome, email ou UID..."
            className="w-full h-10 pl-10 pr-4 rounded-xl bg-[#071024] border border-white/[0.12] text-sm text-white"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | AccountStatus)}
          className="h-10 px-3 rounded-xl bg-[#071024] border border-white/[0.12] text-sm text-white"
        >
          <option value="all">Todos os estados ({users.length})</option>
          <option value="active">Ativas</option>
          <option value="inactive">Inativas</option>
          <option value="suspended">Suspensas</option>
          <option value="blocked">Bloqueadas</option>
        </select>
      </div>

      <div className="rounded-2xl bg-[#071024] border border-white/[0.08] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-white/[0.08] text-slate-400 bg-[#050c1d]">
                <th className="py-3 px-4 font-medium">Utilizador</th>
                <th className="py-3 px-4 font-medium">UID</th>
                <th className="py-3 px-4 font-medium">Função</th>
                <th className="py-3 px-4 font-medium text-right">Encomendas</th>
                <th className="py-3 px-4 font-medium text-right">Volume</th>
                <th className="py-3 px-4 font-medium">Estado</th>
                <th className="py-3 px-4 font-medium text-right">Ação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    Nenhum utilizador encontrado.
                  </td>
                </tr>
              ) : (
                filtered.map((u) => {
                  const userOrders = ordersByUser.get(u.uid) || [];
                  const totalSpent = userOrders.reduce((acc, o) => acc + (o.totalKz || 0), 0);
                  const st = u.accountStatus || 'active';
                  return (
                    <tr key={u.uid} className="hover:bg-white/[0.02]">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-white">{u.displayName || 'Sem nome'}</div>
                        <div className="text-slate-400">{u.email}</div>
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px] text-slate-400 max-w-[140px] truncate">
                        {u.uid}
                      </td>
                      <td className="py-3 px-4 text-slate-300">
                        {u.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase()
                          ? 'Admin Principal'
                          : u.role === 'admin'
                            ? 'Admin'
                            : 'Cliente'}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-white text-right">
                        {userOrders.length}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-cyan-300 text-right whitespace-nowrap">
                        {formatKz(totalSpent)}
                      </td>
                      <td className={`py-3 px-4 font-medium ${ACCOUNT_STATUS_META[st].color}`}>
                        {ACCOUNT_STATUS_META[st].label}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openUser(u)}
                          className="h-8 px-3 rounded-lg bg-electric-500/20 hover:bg-electric-500/35 text-cyan-200 font-medium"
                        >
                          Gerir
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {selectedUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#02050d]/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl bg-[#071024] border border-white/[0.12] overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.08]">
              <div>
                <p className="text-xs text-cyan-300">{selectedUser.email}</p>
                <h3 className="font-display text-lg font-bold text-white">
                  {selectedUser.displayName || 'Utilizador'}
                </h3>
              </div>
              <button type="button" onClick={() => setSelectedUser(null)} className="text-slate-400 hover:text-white p-1">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="overflow-y-auto p-5 space-y-5 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 rounded-xl bg-[#040915] border border-white/[0.08] p-4">
                <div>
                  <span className="text-slate-500">UID</span>
                  <p className="font-mono text-white mt-0.5 break-all">{selectedUser.uid}</p>
                </div>
                <div>
                  <span className="text-slate-500">Telefone</span>
                  <p className="text-white mt-0.5">{selectedUser.phone || 'Não indicado'}</p>
                </div>
                <div>
                  <span className="text-slate-500">Registado em</span>
                  <p className="text-white mt-0.5">{formatDateTimePt(selectedUser.createdAt)}</p>
                </div>
              </div>

              <div className="rounded-xl bg-[#040915] border border-white/[0.08] p-4 space-y-3">
                <h4 className="font-semibold text-white">Controlo de estado da conta</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <select
                    value={draftStatus}
                    onChange={(e) => setDraftStatus(e.target.value as AccountStatus)}
                    className="h-10 px-3 rounded-lg bg-[#071024] border border-white/[0.12] text-white"
                  >
                    <option value="active">Ativa</option>
                    <option value="inactive">Inativa</option>
                    <option value="suspended">Suspensa</option>
                    <option value="blocked">Bloqueada (fraude)</option>
                  </select>
                  <input
                    type="text"
                    value={draftReason}
                    onChange={(e) => setDraftReason(e.target.value)}
                    placeholder="Motivo (ex: atividade suspeita)..."
                    className="h-10 px-3 rounded-lg bg-[#071024] border border-white/[0.12] text-white"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleSaveStatus()}
                    className="btn-tactile h-9 px-4 rounded-lg bg-electric-500 hover:bg-electric-400 text-white font-semibold inline-flex items-center gap-1.5"
                  >
                    {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : draftStatus === 'blocked' ? <Ban className="w-3.5 h-3.5" /> : <UserCheck className="w-3.5 h-3.5" />}
                    Guardar estado
                  </button>
                </div>
              </div>

              <div>
                <h4 className="font-semibold text-white mb-2">
                  Histórico de compras e transações ({(ordersByUser.get(selectedUser.uid) || []).length})
                </h4>
                {(ordersByUser.get(selectedUser.uid) || []).length === 0 ? (
                  <p className="text-slate-400 rounded-lg bg-[#0b1733]/60 p-3">
                    Este utilizador ainda não realizou encomendas.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {(ordersByUser.get(selectedUser.uid) || []).map((order) => (
                      <div
                        key={order.id}
                        className="rounded-lg bg-[#0b1733] p-3 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div>
                          <p className="font-mono font-bold text-white">{order.orderNumber}</p>
                          <p className="text-slate-400">{order.itemsSummary} · {order.paymentMethodName}</p>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className={`font-medium ${STATUS_META[order.status].color}`}>
                            {order.status}
                          </span>
                          <span className="font-mono tabular-nums text-cyan-300 font-bold">
                            {formatKz(order.totalKz)}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedUser(null);
                              onInspectOrder(order);
                            }}
                            className="px-2.5 py-1 rounded bg-white/[0.08] hover:bg-white/[0.15] text-white"
                          >
                            Ver
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ==================== 2. ANNOUNCEMENTS & PROMOS PANEL ==================== */

export function AnnouncementsPromosPanel({
  announcements,
  promotions,
  actor,
  pushToast,
}: {
  announcements: AnnouncementRecord[];
  promotions: PromoCodeRecord[];
  actor: { uid: string; email: string };
  pushToast: PushToastFn;
}) {
  const [annTitle, setAnnTitle] = useState('');
  const [annMsg, setAnnMsg] = useState('');
  const [annSeverity, setAnnSeverity] = useState<'info' | 'promo' | 'warning'>('info');
  const [savingAnn, setSavingAnn] = useState(false);

  const [promoCode, setPromoCode] = useState('');
  const [promoPct, setPromoPct] = useState(5);
  const [promoDesc, setPromoDesc] = useState('');
  const [savingPromo, setSavingPromo] = useState(false);

  const handleCreateAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!annTitle.trim() || !annMsg.trim()) return;
    setSavingAnn(true);
    try {
      await saveAnnouncement(
        {
          id: `ann-${Date.now().toString(36)}`,
          title: annTitle,
          message: annMsg,
          severity: annSeverity,
          active: true,
        },
        true,
        actor
      );
      setAnnTitle('');
      setAnnMsg('');
      pushToast({ type: 'success', title: 'Aviso global publicado em tempo real' });
    } catch {
      pushToast({ type: 'error', title: 'Erro ao publicar aviso' });
    } finally {
      setSavingAnn(false);
    }
  };

  const handleCreatePromo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!promoCode.trim()) return;
    setSavingPromo(true);
    try {
      await savePromoCode(
        {
          id: `promo-${Date.now().toString(36)}`,
          code: promoCode.trim().toUpperCase(),
          discountPercent: promoPct,
          description: promoDesc || `Desconto de ${promoPct}%`,
          active: true,
        },
        true,
        actor
      );
      setPromoCode('');
      setPromoPct(5);
      setPromoDesc('');
      pushToast({ type: 'success', title: 'Código promocional criado' });
    } catch {
      pushToast({ type: 'error', title: 'Erro ao criar código promocional' });
    } finally {
      setSavingPromo(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Announcements */}
      <div className="rounded-2xl bg-[#071024] border border-white/[0.08] p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Megaphone className="w-5 h-5 text-cyan-400" />
          <h2 className="font-display text-lg font-bold text-white">Avisos globais</h2>
        </div>

        <form onSubmit={handleCreateAnnouncement} className="space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              required
              value={annTitle}
              onChange={(e) => setAnnTitle(e.target.value)}
              placeholder="Título do aviso"
              className="sm:col-span-2 h-10 px-3 rounded-lg bg-[#040915] border border-white/[0.12] text-white"
            />
            <select
              value={annSeverity}
              onChange={(e) => setAnnSeverity(e.target.value as 'info' | 'promo' | 'warning')}
              className="h-10 px-3 rounded-lg bg-[#040915] border border-white/[0.12] text-white"
            >
              <option value="info">Informação</option>
              <option value="promo">Promoção</option>
              <option value="warning">Alerta</option>
            </select>
          </div>
          <input
            type="text"
            required
            value={annMsg}
            onChange={(e) => setAnnMsg(e.target.value)}
            placeholder="Mensagem exibida no topo da plataforma em tempo real..."
            className="w-full h-10 px-3 rounded-lg bg-[#040915] border border-white/[0.12] text-white"
          />
          <button
            type="submit"
            disabled={savingAnn}
            className="btn-tactile h-9 px-4 rounded-lg bg-electric-500 hover:bg-electric-400 text-white font-semibold inline-flex items-center gap-1.5"
          >
            {savingAnn ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
            Publicar aviso
          </button>
        </form>

        <div className="space-y-2 pt-2 border-t border-white/[0.07]">
          {announcements.length === 0 ? (
            <p className="text-xs text-slate-400">Nenhum aviso publicado.</p>
          ) : (
            announcements.map((a) => (
              <div key={a.id} className="rounded-xl bg-[#0b1733] p-3 flex items-start justify-between gap-3 text-xs">
                <div>
                  <p className="font-semibold text-white">
                    {a.title} <span className="text-[10px] text-slate-400 ml-1">({a.severity})</span>
                  </p>
                  <p className="text-slate-300 mt-0.5">{a.message}</p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void saveAnnouncement({ ...a, active: !a.active }, false, actor)}
                    className={`px-2 py-1 rounded text-[11px] ${
                      a.active ? 'bg-emerald-500/20 text-emerald-200' : 'bg-slate-700 text-slate-300'
                    }`}
                  >
                    {a.active ? 'Ativo' : 'Pausado'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteAnnouncement(a.id, a.title, actor)}
                    className="p-1.5 rounded text-slate-400 hover:text-rose-400"
                    aria-label="Eliminar aviso"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Promo Codes */}
      <div className="rounded-2xl bg-[#071024] border border-white/[0.08] p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Tag className="w-5 h-5 text-emerald-400" />
          <h2 className="font-display text-lg font-bold text-white">Códigos promocionais</h2>
        </div>

        <form onSubmit={handleCreatePromo} className="space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              required
              value={promoCode}
              onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
              placeholder="EX: ETC10"
              maxLength={32}
              className="sm:col-span-2 h-10 px-3 rounded-lg bg-[#040915] border border-white/[0.12] text-white font-mono uppercase"
            />
            <input
              type="number"
              min={1}
              max={90}
              required
              value={promoPct}
              onChange={(e) => setPromoPct(Number(e.target.value) || 1)}
              className="h-10 px-3 rounded-lg bg-[#040915] border border-white/[0.12] text-white font-mono tabular-nums"
              placeholder="%"
            />
          </div>
          <input
            type="text"
            value={promoDesc}
            onChange={(e) => setPromoDesc(e.target.value)}
            placeholder="Descrição curta da promoção..."
            className="w-full h-10 px-3 rounded-lg bg-[#040915] border border-white/[0.12] text-white"
          />
          <button
            type="submit"
            disabled={savingPromo}
            className="btn-tactile h-9 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold inline-flex items-center gap-1.5"
          >
            {savingPromo ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
            Criar código
          </button>
        </form>

        <div className="space-y-2 pt-2 border-t border-white/[0.07]">
          {promotions.length === 0 ? (
            <p className="text-xs text-slate-400">Nenhum código promocional ativo.</p>
          ) : (
            promotions.map((p) => (
              <div key={p.id} className="rounded-xl bg-[#0b1733] p-3 flex items-center justify-between gap-3 text-xs">
                <div>
                  <p className="font-mono font-bold text-emerald-300">
                    {p.code} <span className="text-white ml-1">-{p.discountPercent}%</span>
                  </p>
                  <p className="text-slate-400">{p.description}</p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void savePromoCode({ ...p, active: !p.active }, false, actor)}
                    className={`px-2 py-1 rounded text-[11px] ${
                      p.active ? 'bg-emerald-500/20 text-emerald-200' : 'bg-slate-700 text-slate-300'
                    }`}
                  >
                    {p.active ? 'Ativo' : 'Pausado'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void deletePromoCode(p.id, p.code, actor)}
                    className="p-1.5 rounded text-slate-400 hover:text-rose-400"
                    aria-label="Eliminar código"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

/* ==================== 3. SESSIONS & SECONDARY ADMINS PANEL ==================== */

export function SessionsAdminsPanel({
  adminRoles,
  users,
  isPrimaryAdmin,
  actor,
  pushToast,
}: {
  adminRoles: AdminRoleRecord[];
  users: UserProfile[];
  isPrimaryAdmin: boolean;
  actor: { uid: string; email: string };
  pushToast: PushToastFn;
}) {
  const { fetchMasterSessions, revokeMasterSession, revokeOtherMasterSessions } = useAuth();
  const [sessions, setSessions] = useState<MasterSessionInfo[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [newAdminUid, setNewAdminUid] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [addingAdmin, setAddingAdmin] = useState(false);

  const loadSessions = async () => {
    setLoadingSessions(true);
    try {
      const list = await fetchMasterSessions();
      setSessions(list);
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Erro ao carregar sessões',
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setLoadingSessions(false);
    }
  };

  React.useEffect(() => {
    void loadSessions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleRevoke = async (id: string) => {
    try {
      await revokeMasterSession(id);
      pushToast({ type: 'success', title: 'Sessão encerrada remotamente' });
      await loadSessions();
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Erro ao encerrar sessão',
        description: err instanceof Error ? err.message : undefined,
      });
    }
  };

  const handleRevokeOthers = async () => {
    try {
      const count = await revokeOtherMasterSessions();
      pushToast({ type: 'success', title: `${count} outra(s) sessão(ões) encerrada(s)` });
      await loadSessions();
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Erro ao encerrar outras sessões',
        description: err instanceof Error ? err.message : undefined,
      });
    }
  };

  const handleAddAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isPrimaryAdmin) return;
    if (!newAdminUid.trim() || !newAdminEmail.trim()) return;
    setAddingAdmin(true);
    try {
      await addSecondaryAdmin({
        uid: sanitizeId(newAdminUid.trim()),
        email: newAdminEmail.trim(),
        actor,
      });
      setNewAdminUid('');
      setNewAdminEmail('');
      pushToast({ type: 'success', title: 'Administrador secundário adicionado' });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Erro ao adicionar administrador',
        description: err instanceof Error ? err.message.slice(0, 120) : undefined,
      });
    } finally {
      setAddingAdmin(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Remote Master Sessions */}
      <div className="rounded-2xl bg-[#071024] border border-white/[0.08] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <KeyRound className="w-5 h-5 text-cyan-400" />
            <div>
              <h2 className="font-display text-lg font-bold text-white">Sessões Master ativas</h2>
              <p className="text-xs text-slate-400">
                Tokens mantidos apenas em memória com revogação imediata no servidor.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleRevokeOthers()}
              className="btn-tactile h-9 px-3 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/30 text-amber-200 text-xs font-medium"
            >
              Encerrar outras sessões
            </button>
            <button
              type="button"
              onClick={() => void loadSessions()}
              className="btn-tactile h-9 px-3 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.1] text-white text-xs inline-flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingSessions ? 'animate-spin' : ''}`} />
              Atualizar
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-white/[0.08] text-slate-400">
                <th className="py-2.5 px-3 font-medium">Sessão</th>
                <th className="py-2.5 px-3 font-medium">IP</th>
                <th className="py-2.5 px-3 font-medium">Dispositivo</th>
                <th className="py-2.5 px-3 font-medium">Última atividade</th>
                <th className="py-2.5 px-3 font-medium">Estado</th>
                <th className="py-2.5 px-3 font-medium text-right">Ação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {sessions.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-slate-400">
                    Nenhuma sessão encontrada.
                  </td>
                </tr>
              ) : (
                sessions.map((s) => (
                  <tr key={s.id}>
                    <td className="py-2.5 px-3 font-mono text-white">
                      {s.id.slice(0, 10)} {s.isCurrent && <span className="text-cyan-300">(atual)</span>}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-300">{s.ip}</td>
                    <td className="py-2.5 px-3 text-slate-400 max-w-[200px] truncate">{s.userAgent}</td>
                    <td className="py-2.5 px-3 font-mono text-slate-400 whitespace-nowrap">
                      {formatDateTimePt(s.lastSeenAt)}
                    </td>
                    <td className={`py-2.5 px-3 font-medium ${s.revoked ? 'text-rose-300' : 'text-emerald-300'}`}>
                      {s.revoked ? 'Revogada' : 'Ativa'}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      {!s.revoked && (
                        <button
                          type="button"
                          onClick={() => void handleRevoke(s.id)}
                          className="px-2.5 py-1 rounded bg-rose-500/15 hover:bg-rose-500/30 text-rose-200"
                        >
                          Revogar
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Secondary Admins (Exclusive to Primary Admin) */}
      <div className="rounded-2xl bg-[#071024] border border-white/[0.08] p-5 space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-emerald-400" />
          <div>
            <h2 className="font-display text-lg font-bold text-white">
              Administradores autorizados
            </h2>
            <p className="text-xs text-slate-400">
              Administrador principal: <span className="text-cyan-300">{ADMIN_EMAIL}</span>. Apenas o administrador principal pode gerir administradores secundários.
            </p>
          </div>
        </div>

        {isPrimaryAdmin && (
          <form onSubmit={handleAddAdmin} className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
            <select
              value={newAdminUid}
              onChange={(e) => {
                const uid = e.target.value;
                setNewAdminUid(uid);
                const found = users.find((u) => u.uid === uid);
                if (found) setNewAdminEmail(found.email);
              }}
              className="h-10 px-3 rounded-lg bg-[#040915] border border-white/[0.12] text-white"
            >
              <option value="">Selecionar utilizador existente...</option>
              {users
                .filter((u) => u.email?.toLowerCase() !== ADMIN_EMAIL.toLowerCase())
                .map((u) => (
                  <option key={u.uid} value={u.uid}>
                    {u.displayName} ({u.email})
                  </option>
                ))}
            </select>
            <input
              type="email"
              required
              value={newAdminEmail}
              onChange={(e) => setNewAdminEmail(e.target.value)}
              placeholder="Email do utilizador"
              className="h-10 px-3 rounded-lg bg-[#040915] border border-white/[0.12] text-white"
            />
            <button
              type="submit"
              disabled={addingAdmin || !newAdminUid}
              className="btn-tactile h-10 px-4 rounded-lg bg-electric-500 hover:bg-electric-400 disabled:opacity-40 text-white font-semibold inline-flex items-center justify-center gap-1.5"
            >
              {addingAdmin ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserPlus className="w-3.5 h-3.5" />}
              Conceder acesso
            </button>
          </form>
        )}

        <div className="space-y-2">
          <div className="rounded-xl bg-cyan-500/10 border border-cyan-400/25 p-3 flex items-center justify-between text-xs">
            <div>
              <p className="font-semibold text-white">{ADMIN_EMAIL}</p>
              <p className="text-cyan-300 text-[11px]">Administrador principal (protegido)</p>
            </div>
          </div>
          {adminRoles.map((adm) => (
            <div key={adm.id} className="rounded-xl bg-[#0b1733] p-3 flex items-center justify-between text-xs">
              <div>
                <p className="font-semibold text-white">{adm.email}</p>
                <p className="font-mono text-[11px] text-slate-400">{adm.uid}</p>
              </div>
              {isPrimaryAdmin && (
                <button
                  type="button"
                  onClick={() => void removeSecondaryAdmin({ admin: adm, actor })}
                  className="px-3 py-1 rounded bg-rose-500/15 hover:bg-rose-500/30 text-rose-200"
                >
                  Revogar
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ==================== 4. ERRORS & SECURITY LOGS PANEL ==================== */

export function ErrorsLogsPanel({
  systemErrors,
  logs,
  pushToast,
}: {
  systemErrors: SystemErrorRecord[];
  logs: AdminLogRecord[];
  pushToast: PushToastFn;
}) {
  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-[#071024] border border-white/[0.08] p-5 space-y-4">
        <div className="flex items-center gap-2">
          <AlertCircle className="w-5 h-5 text-amber-300" />
          <h2 className="font-display text-lg font-bold text-white">
            Monitorização de erros ({systemErrors.filter((e) => !e.resolved).length} em aberto)
          </h2>
        </div>

        {systemErrors.length === 0 ? (
          <p className="text-xs text-slate-400 py-4">
            Nenhum erro técnico registado pela plataforma.
          </p>
        ) : (
          <div className="space-y-2 text-xs">
            {systemErrors.map((err) => (
              <div
                key={err.id}
                className={`rounded-xl border p-3 flex flex-wrap items-start justify-between gap-3 ${
                  err.resolved
                    ? 'bg-[#040915] border-white/[0.05] opacity-70'
                    : 'bg-rose-500/5 border-rose-400/25'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-white">
                    {err.source}{' '}
                    <span className="font-mono text-[11px] text-slate-400 ml-2">
                      {formatDateTimePt(err.createdAt)} · {err.userEmail}
                    </span>
                  </p>
                  <p className="text-slate-300 mt-1 break-words">{err.message}</p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      resolveSystemError(err.id, !err.resolved)
                        .then(() => pushToast({ type: 'success', title: err.resolved ? 'Reaberto' : 'Marcado como resolvido' }))
                        .catch(() => pushToast({ type: 'error', title: 'Erro ao atualizar' }))
                    }
                    className="px-2.5 py-1 rounded bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25"
                  >
                    {err.resolved ? 'Reabrir' : 'Resolver'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteSystemError(err.id)}
                    className="p-1.5 rounded text-slate-400 hover:text-rose-400"
                    aria-label="Eliminar erro"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="rounded-2xl bg-[#071024] border border-white/[0.08] overflow-hidden">
        <div className="px-5 py-4 border-b border-white/[0.08] flex items-center gap-2">
          <History className="w-5 h-5 text-cyan-400" />
          <h2 className="font-display text-lg font-bold text-white">
            Registo imutável de auditoria ({logs.length})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-white/[0.08] text-slate-400 bg-[#050c1d]">
                <th className="py-3 px-4 font-medium">Data/Hora</th>
                <th className="py-3 px-4 font-medium">Administrador</th>
                <th className="py-3 px-4 font-medium">Ação</th>
                <th className="py-3 px-4 font-medium">Alvo</th>
                <th className="py-3 px-4 font-medium">Detalhes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-slate-400">
                    Ainda não existem ações administrativas registadas.
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-3 px-4 text-slate-400 whitespace-nowrap font-mono tabular-nums">
                      {formatDateTimePt(log.createdAt)}
                    </td>
                    <td className="py-3 px-4 text-white">{log.actorEmail}</td>
                    <td className="py-3 px-4 text-cyan-300 font-medium">{log.action}</td>
                    <td className="py-3 px-4 text-slate-300 font-mono">{log.targetId}</td>
                    <td className="py-3 px-4 text-slate-400">{log.details}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/* ==================== 5. BACKUP & RECOVERY PANEL ==================== */

export function BackupRecoveryPanel({
  actor,
  pushToast,
}: {
  actor: { uid: string; email: string };
  pushToast: PushToastFn;
}) {
  const [exporting, setExporting] = useState(false);
  const [restoring, setRestoring] = useState(false);

  const handleExport = async () => {
    setExporting(true);
    try {
      const payload = await exportFullBackupData();
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `etc-recarga-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      pushToast({
        type: 'success',
        title: 'Backup JSON exportado',
        description: `${payload.products.length} produtos, ${payload.orders.length} encomendas e ${payload.users.length} utilizadores incluídos.`,
      });
    } catch {
      pushToast({ type: 'error', title: 'Erro ao exportar backup' });
    } finally {
      setExporting(false);
    }
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (
      !window.confirm(
        'Tens a certeza que queres restaurar catálogo, métodos de pagamento, configurações e promoções a partir deste ficheiro JSON?'
      )
    ) {
      e.target.value = '';
      return;
    }
    setRestoring(true);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Partial<FullBackupPayload>;
      const result = await restoreCatalogFromBackup(parsed, actor);
      pushToast({
        type: 'success',
        title: 'Backup restaurado com sucesso',
        description: `${result.restoredProducts} produtos, ${result.restoredMethods} métodos e ${result.restoredPromos} promoções atualizados.`,
      });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Falha ao restaurar backup',
        description: err instanceof Error ? err.message.slice(0, 140) : 'Ficheiro JSON inválido.',
      });
    } finally {
      setRestoring(false);
      e.target.value = '';
    }
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
      <div className="rounded-2xl bg-[#071024] border border-white/[0.08] p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <Download className="w-5 h-5 text-cyan-400" />
          <h2 className="font-display text-lg font-bold text-white">Exportar cópia de segurança</h2>
        </div>
        <p className="text-xs text-slate-400 leading-relaxed">
          Gera um ficheiro JSON completo com todos os produtos, métodos de pagamento, configurações globais, avisos, códigos promocionais, encomendas e perfis de utilizadores (sem palavras-passe ou segredos).
        </p>
        <button
          type="button"
          disabled={exporting}
          onClick={() => void handleExport()}
          className="btn-tactile h-11 px-5 rounded-xl bg-electric-500 hover:bg-electric-400 text-white text-sm font-semibold inline-flex items-center gap-2"
        >
          {exporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
          Descarregar backup JSON
        </button>
      </div>

      <div className="rounded-2xl bg-[#071024] border border-white/[0.08] p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <Upload className="w-5 h-5 text-emerald-400" />
          <h2 className="font-display text-lg font-bold text-white">Restaurar catálogo e definições</h2>
        </div>
        <p className="text-xs text-slate-400 leading-relaxed">
          Importa um ficheiro de backup JSON gerado anteriormente para repor produtos, métodos de pagamento, taxas, câmbio e promoções. As encomendas históricas dos clientes nunca são apagadas neste restauro.
        </p>
        <label className="btn-tactile h-11 px-5 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.14] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer">
          {restoring ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4 text-emerald-300" />}
          <span>{restoring ? 'A restaurar...' : 'Selecionar ficheiro JSON'}</span>
          <input
            type="file"
            accept=".json,application/json"
            onChange={(e) => void handleRestoreFile(e)}
            disabled={restoring}
            className="hidden"
          />
        </label>
      </div>
    </div>
  );
}
