'use client';

import DataTable from '@/components/ui/DataTable';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ShieldCheck,
  UserPlus,
  KeyRound,
  RefreshCw,
  Ban,
  CheckCircle2,
  ScrollText,
  ShieldAlert,
  FileCheck2,
} from 'lucide-react';
import { useAuth } from '@/lib/context/AuthContext';
import type { UserRole } from '@/types';

interface AccountRow {
  id: string;
  email: string;
  role: UserRole;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string | null;
  employeeId: string | null;
  employeeName: string | null;
  employeeCode: string | null;
  departmentName: string | null;
}

interface EmployeeOption {
  id: string;
  fullName: string;
  employeeCode: string | null;
  departmentName: string | null;
  linkedUserId: string | null;
}

interface AuditLogRow {
  id: string;
  user_email: string | null;
  user_role: string | null;
  action_type: string;
  entity_name: string;
  record_id: string;
  description: string | null;
  ip_address: string | null;
  created_at: string;
}

interface HelpdeskTicketRow {
  id: string;
  employeeId: string | null;
  isWhistleblowing: boolean;
  ticketCategory: string;
  subject: string;
  detail: string;
  priority: string;
  status: string;
  createdAt: string;
}

interface PolicyComplianceRow {
  id: string;
  documentCode?: string;
  document_code?: string;
  title: string;
  version?: string;
  acknowledgedCount?: number;
  acknowledged_count?: number;
  totalEmployees?: number;
  total_employees?: number;
  complianceRate?: number;
  compliance_rate?: number;
}

type AdminTab = 'accounts' | 'audit' | 'helpdesk' | 'compliance';

const ROLE_LABEL: Record<UserRole, string> = {
  SUPER_ADMIN: 'Super Admin',
  BOD: 'Direksi (BOD)',
  HR_MANAGER: 'HR Manager',
  PEOPLE_MANAGER: 'People Manager',
  EMPLOYEE: 'Karyawan',
};

const ROLES: UserRole[] = [
  'SUPER_ADMIN',
  'BOD',
  'HR_MANAGER',
  'PEOPLE_MANAGER',
  'EMPLOYEE',
];

function fmtDate(value: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
}

function fmtDateTime(value: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Manajemen akun, peran, dan pengawasan sistem — khusus SUPER_ADMIN.
 *
 * Akun tidak pernah dihapus, hanya dinonaktifkan, karena `users.id` direferensikan
 * riwayat disposisi surat. Perubahan peran menyentuh otorisasi, sehingga seluruh
 * aksi di sini hanya tersedia bagi SUPER_ADMIN (lihat `user:manage` di RBAC).
 */
export default function AccountManagementPanel() {
  const { activeRole } = useAuth();
  const canManage = activeRole === 'SUPER_ADMIN';

  const [tab, setTab] = useState<AdminTab>('accounts');
  const [rows, setRows] = useState<AccountRow[]>([]);
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({
    email: '',
    role: 'EMPLOYEE' as UserRole,
    employeeId: '',
    password: '',
  });
  const [saving, setSaving] = useState(false);

  const [auditLogs, setAuditLogs] = useState<AuditLogRow[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);
  const [tickets, setTickets] = useState<HelpdeskTicketRow[]>([]);
  const [ticketsLoading, setTicketsLoading] = useState(false);
  const [complianceItems, setComplianceItems] = useState<PolicyComplianceRow[]>([]);
  const [complianceLoading, setComplianceLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setErr(null);
    try {
      const res = await fetch('/api/v1/admin/users');
      if (res.status === 403) {
        setErr('Hanya Super Admin yang dapat membuka manajemen akun.');
        setRows([]);
        setEmployees([]);
        return;
      }
      if (!res.ok) {
        setErr('Gagal memuat daftar akun.');
        return;
      }
      const json = await res.json();
      setRows(json?.data?.items ?? []);
      setEmployees(json?.data?.employees ?? []);
    } catch {
      setErr('Gagal memuat daftar akun.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadAudit = useCallback(async () => {
    setAuditLoading(true);
    setErr(null);
    try {
      const res = await fetch('/api/v1/admin/audit-logs?limit=100');
      if (!res.ok) {
        setErr('Gagal memuat log audit.');
        return;
      }
      const json = await res.json();
      setAuditLogs(json?.data?.items ?? []);
    } catch {
      setErr('Gagal memuat log audit.');
    } finally {
      setAuditLoading(false);
    }
  }, []);

  const loadTickets = useCallback(async () => {
    setTicketsLoading(true);
    setErr(null);
    try {
      const res = await fetch('/api/v1/governance/helpdesk');
      if (!res.ok) {
        setErr('Gagal memuat daftar tiket Helpdesk & WBS.');
        return;
      }
      const json = await res.json();
      setTickets(json?.data?.items ?? []);
    } catch {
      setErr('Gagal memuat daftar tiket Helpdesk & WBS.');
    } finally {
      setTicketsLoading(false);
    }
  }, []);

  const loadCompliance = useCallback(async () => {
    setComplianceLoading(true);
    setErr(null);
    try {
      const res = await fetch('/api/v1/policies/compliance');
      if (!res.ok) {
        setErr('Gagal memuat laporan kepatuhan SOP.');
        return;
      }
      const json = await res.json();
      setComplianceItems(json?.data?.items ?? []);
    } catch {
      setErr('Gagal memuat laporan kepatuhan SOP.');
    } finally {
      setComplianceLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!canManage) return;
    if (tab === 'audit') loadAudit();
    if (tab === 'helpdesk') loadTickets();
    if (tab === 'compliance') loadCompliance();
  }, [tab, canManage, loadAudit, loadTickets, loadCompliance]);

  const unlinkedEmployees = useMemo(
    () => employees.filter((e) => !e.linkedUserId),
    [employees]
  );

  const summary = useMemo(() => {
    const active = rows.filter((r) => r.isActive).length;
    const perRole = ROLES.map((role) => ({
      role,
      count: rows.filter((r) => r.role === role && r.isActive).length,
    }));
    return { total: rows.length, active, inactive: rows.length - active, perRole };
  }, [rows]);

  const patch = async (id: string, body: Record<string, unknown>, successMessage: string) => {
    setBusyId(id);
    setErr(null);
    setMsg(null);
    try {
      const res = await fetch(`/api/v1/admin/users/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok) {
        setErr(json?.detail ?? json?.message ?? 'Gagal memperbarui akun.');
        return;
      }
      setMsg(successMessage);
      await load();
    } catch {
      setErr('Gagal memperbarui akun.');
    } finally {
      setBusyId(null);
    }
  };

  const changeRole = async (row: AccountRow, nextRole: UserRole) => {
    if (nextRole === row.role) return;
    const okConfirm =
      typeof window !== 'undefined'
        ? window.confirm(
            `Ubah peran ${row.email} dari ${ROLE_LABEL[row.role]} menjadi ${ROLE_LABEL[nextRole]}? Sesi aktif akun ini akan dicabut.`
          )
        : true;
    if (!okConfirm) return;
    await patch(row.id, { role: nextRole }, `Peran ${row.email} diperbarui.`);
  };

  const changeEmployee = async (row: AccountRow, nextEmployeeId: string) => {
    const value = nextEmployeeId ? nextEmployeeId : null;
    if (value === (row.employeeId ?? null)) return;
    await patch(
      row.id,
      { employeeId: value },
      value ? `Akun ${row.email} ditautkan ke karyawan.` : `Tautan karyawan ${row.email} dilepas.`
    );
  };

  const createAccount = async () => {
    setSaving(true);
    setErr(null);
    setMsg(null);
    try {
      const res = await fetch('/api/v1/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: form.email,
          role: form.role,
          employeeId: form.employeeId ? form.employeeId : null,
          password: form.password,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErr(json?.detail ?? json?.message ?? 'Gagal membuat akun.');
        return;
      }
      setMsg('Akun berhasil dibuat.');
      setShowCreate(false);
      setForm({ email: '', role: 'EMPLOYEE', employeeId: '', password: '' });
      await load();
    } catch {
      setErr('Gagal membuat akun.');
    } finally {
      setSaving(false);
    }
  };

  const resetPassword = async (row: AccountRow) => {
    const next = typeof window !== 'undefined'
      ? window.prompt(`Kata sandi baru untuk ${row.email} (min. 8 karakter):`)
      : null;
    if (!next) return;
    if (next.length < 8) {
      setErr('Kata sandi minimal 8 karakter.');
      return;
    }
    await patch(row.id, { password: next }, `Kata sandi ${row.email} diperbarui.`);
  };

  const refreshActiveTab = () => {
    if (tab === 'accounts') load();
    else if (tab === 'audit') loadAudit();
    else if (tab === 'helpdesk') loadTickets();
    else if (tab === 'compliance') loadCompliance();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-lg font-bold text-[#0f172a]">
            <ShieldCheck className="h-5 w-5 text-[#007a5a]" />
            Manajemen Akun &amp; Pengawasan Sistem
          </h1>
          <p className="mt-1 text-xs text-[#64748b]">
            Kelola akun, peran, tautan karyawan, serta pantau log audit, tiket WBS, dan kepatuhan SOP.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={refreshActiveTab}
            className="flex items-center gap-1.5 rounded-lg border border-[#e2e8f0] bg-white px-3 py-2 text-xs font-semibold text-[#475569] hover:bg-[#f8fafc]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Muat Ulang
          </button>
          {canManage && tab === 'accounts' && (
            <button
              onClick={() => setShowCreate((v) => !v)}
              className="flex items-center gap-1.5 rounded-lg bg-[#007a5a] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#00684a]"
            >
              <UserPlus className="h-3.5 w-3.5" />
              Akun Baru
            </button>
          )}
        </div>
      </div>

      {canManage && (
        <div className="flex flex-wrap gap-2 border-b border-[#e2e8f0] pb-2">
          {[
            { id: 'accounts' as AdminTab, label: 'Manajemen Akun', icon: ShieldCheck },
            { id: 'audit' as AdminTab, label: 'Log Audit', icon: ScrollText },
            { id: 'helpdesk' as AdminTab, label: 'Helpdesk & WBS', icon: ShieldAlert },
            { id: 'compliance' as AdminTab, label: 'Kepatuhan SOP', icon: FileCheck2 },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-[#007a5a] text-white'
                    : 'bg-white border border-[#e2e8f0] text-[#475569] hover:bg-[#f8fafc]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>
      )}

      {!canManage && (
        <div className="rounded-lg border border-[#fde68a] bg-[#fef3c7] p-3 text-xs font-semibold text-[#92400e]">
          Anda membuka halaman ini tanpa hak SUPER_ADMIN. Daftar akun disembunyikan.
        </div>
      )}

      {err && (
        <div className="rounded-lg border border-[#fecaca] bg-[#fee2e2] p-3 text-xs font-semibold text-[#b91c1c]">
          {err}
        </div>
      )}
      {msg && (
        <div className="rounded-lg border border-[#b7e1cd] bg-[#e6f4ea] p-3 text-xs font-semibold text-[#137333]">
          {msg}
        </div>
      )}

      {tab === 'accounts' && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: 'Total Akun', value: summary.total },
              { label: 'Aktif', value: summary.active },
              { label: 'Nonaktif', value: summary.inactive },
              { label: 'Peran Terpakai', value: summary.perRole.filter((r) => r.count > 0).length },
            ].map((card) => (
              <div key={card.label} className="rounded-xl border border-[#e2e8f0] bg-white p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-[#94a3b8]">{card.label}</p>
                <p className="mt-1 text-xl font-bold text-[#0f172a]">{card.value}</p>
              </div>
            ))}
          </div>

          {showCreate && canManage && (
            <div className="rounded-xl border border-[#c7e7d3] bg-[#f4fbf7] p-4">
              <h2 className="text-sm font-bold text-[#0f172a]">Buat Akun Baru</h2>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <label className="text-xs font-semibold text-[#475569]">
                  Email
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    placeholder="nama@eperformiq.co.id"
                    className="mt-1 w-full rounded-lg border border-[#e2e8f0] bg-white px-3 py-2 text-xs text-[#0f172a]"
                  />
                </label>
                <label className="text-xs font-semibold text-[#475569]">
                  Peran
                  <select
                    value={form.role}
                    onChange={(e) => setForm({ ...form, role: e.target.value as UserRole })}
                    className="mt-1 w-full rounded-lg border border-[#e2e8f0] bg-white px-3 py-2 text-xs text-[#0f172a]"
                  >
                    {ROLES.map((r) => (
                      <option key={r} value={r}>{ROLE_LABEL[r]}</option>
                    ))}
                  </select>
                </label>
                <label className="text-xs font-semibold text-[#475569]">
                  Tautkan Karyawan (Opsional)
                  <select
                    value={form.employeeId}
                    onChange={(e) => setForm({ ...form, employeeId: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-[#e2e8f0] bg-white px-3 py-2 text-xs text-[#0f172a]"
                  >
                    <option value="">— Tidak tertaut —</option>
                    {unlinkedEmployees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.fullName}{emp.employeeCode ? ` (${emp.employeeCode})` : ''}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-xs font-semibold text-[#475569]">
                  Kata Sandi Awal
                  <input
                    type="password"
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    placeholder="min. 8 karakter"
                    className="mt-1 w-full rounded-lg border border-[#e2e8f0] bg-white px-3 py-2 text-xs text-[#0f172a]"
                  />
                </label>
              </div>
              <div className="mt-3 flex items-center gap-2">
                <button
                  onClick={createAccount}
                  disabled={saving || !form.email || form.password.length < 8}
                  className="rounded-lg bg-[#007a5a] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#00684a] disabled:opacity-50"
                >
                  {saving ? 'Menyimpan…' : 'Simpan Akun'}
                </button>
                <button
                  onClick={() => setShowCreate(false)}
                  className="rounded-lg border border-[#e2e8f0] bg-white px-3.5 py-2 text-xs font-semibold text-[#475569]"
                >
                  Batal
                </button>
              </div>
            </div>
          )}

          <div className="rounded-xl border border-[#e2e8f0] bg-white">
            {loading ? (
              <p className="p-6 text-center text-xs text-[#64748b]">Memuat akun…</p>
            ) : (
              <div className="p-3">
                <DataTable
                  rows={rows}
                  rowKey={(r) => r.id}
                  searchPlaceholder="Cari email, nama, atau peran…"
                  itemLabel="akun"
                  emptyMessage="Tidak ada akun yang cocok."
                  maxHeight="440px"
                  columns={[
                    {
                      key: 'email',
                      header: 'Email',
                      value: (r) => r.email,
                      render: (r) => <span className="font-semibold text-[#0f172a]">{r.email}</span>,
                    },
                    {
                      key: 'karyawan',
                      header: 'Karyawan',
                      value: (r) => r.employeeName ?? r.employeeCode ?? '',
                      render: (r) =>
                        canManage ? (
                          <select
                            value={r.employeeId ?? ''}
                            disabled={busyId === r.id}
                            onChange={(e) => changeEmployee(r, e.target.value)}
                            aria-label={`Karyawan ${r.email}`}
                            className="max-w-[210px] rounded-lg border border-[#e2e8f0] bg-white px-2 py-1 text-[11px] text-[#0f172a]"
                          >
                            <option value="">— tidak tertaut —</option>
                            {employees
                              .filter((emp) => !emp.linkedUserId || emp.linkedUserId === r.id)
                              .map((emp) => (
                                <option key={emp.id} value={emp.id}>
                                  {emp.fullName}{emp.employeeCode ? ` (${emp.employeeCode})` : ''}
                                </option>
                              ))}
                          </select>
                        ) : (
                          <span className="text-[#475569]">
                            {r.employeeName ?? <span className="text-[#94a3b8]">— tidak tertaut —</span>}
                            {r.employeeCode && <span className="ml-1 text-[10px] text-[#94a3b8]">({r.employeeCode})</span>}
                          </span>
                        ),
                    },
                    {
                      key: 'peran',
                      header: 'Peran',
                      value: (r) => ROLE_LABEL[r.role] ?? r.role,
                      render: (r) =>
                        canManage ? (
                          <select
                            value={r.role}
                            disabled={busyId === r.id}
                            onChange={(e) => changeRole(r, e.target.value as UserRole)}
                            aria-label={`Peran ${r.email}`}
                            className="rounded-lg border border-[#e2e8f0] bg-white px-2 py-1 text-[11px] font-semibold text-[#0f172a]"
                          >
                            {ROLES.map((role) => (
                              <option key={role} value={role}>{ROLE_LABEL[role]}</option>
                            ))}
                          </select>
                        ) : (
                          <span className="font-semibold text-[#475569]">{ROLE_LABEL[r.role]}</span>
                        ),
                    },
                    {
                      key: 'status',
                      header: 'Status',
                      value: (r) => (r.isActive ? 'Aktif' : 'Nonaktif'),
                      render: (r) => (
                        <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${r.isActive ? 'bg-[#e6f4ea] text-[#137333]' : 'bg-[#f1f5f9] text-[#64748b]'}`}>
                          {r.isActive ? <CheckCircle2 className="h-3 w-3" /> : <Ban className="h-3 w-3" />}
                          {r.isActive ? 'Aktif' : 'Nonaktif'}
                        </span>
                      ),
                    },
                    {
                      key: 'login',
                      header: 'Login Terakhir',
                      value: (r) => fmtDate(r.lastLoginAt),
                      render: (r) => <span className="text-[#475569]">{fmtDate(r.lastLoginAt)}</span>,
                    },
                    ...(canManage
                      ? [{
                          key: 'aksi',
                          header: 'Aksi',
                          value: () => '',
                          render: (r: AccountRow) => (
                            <div className="flex items-center gap-1.5">
                              <button
                                onClick={() => resetPassword(r)}
                                disabled={busyId === r.id}
                                className="flex items-center gap-1 rounded-lg border border-[#e2e8f0] bg-white px-2 py-1 text-[10px] font-semibold text-[#475569] hover:bg-[#f8fafc] disabled:opacity-50"
                              >
                                <KeyRound className="h-3 w-3" />
                                Reset Sandi
                              </button>
                              <button
                                onClick={() => patch(r.id, { isActive: !r.isActive }, `Akun ${r.email} ${r.isActive ? 'dinonaktifkan' : 'diaktifkan'}.`)}
                                disabled={busyId === r.id}
                                className={`rounded-lg px-2 py-1 text-[10px] font-semibold disabled:opacity-50 ${r.isActive ? 'border border-[#fecaca] bg-[#fee2e2] text-[#b91c1c]' : 'border border-[#b7e1cd] bg-[#e6f4ea] text-[#137333]'}`}
                              >
                                {r.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                              </button>
                            </div>
                          ),
                        }]
                      : []),
                  ]}
                />
              </div>
            )}
          </div>
        </>
      )}

      {tab === 'audit' && canManage && (
        <div className="rounded-xl border border-[#e2e8f0] bg-white p-3">
          {auditLoading ? (
            <p className="p-6 text-center text-xs text-[#64748b]">Memuat log audit…</p>
          ) : (
            <DataTable
              rows={auditLogs}
              rowKey={(r) => String(r.id)}
              searchPlaceholder="Cari pelaku, aksi, entitas, atau deskripsi…"
              itemLabel="log audit"
              emptyMessage="Belum ada log audit tercatat."
              maxHeight="480px"
              columns={[
                { key: 'waktu', header: 'Waktu', value: (r) => fmtDateTime(r.created_at), render: (r) => <span className="text-[#475569] whitespace-nowrap">{fmtDateTime(r.created_at)}</span> },
                { key: 'pelaku', header: 'Pelaku', value: (r) => r.user_email ?? 'Sistem', render: (r) => <span className="font-semibold text-[#0f172a]">{r.user_email ?? 'Sistem'}</span> },
                { key: 'aksi', header: 'Aksi', value: (r) => r.action_type, render: (r) => <span className="rounded bg-[#f1f5f9] px-1.5 py-0.5 text-[10px] font-bold text-[#334155]">{r.action_type}</span> },
                { key: 'entitas', header: 'Entitas', value: (r) => r.entity_name, render: (r) => <span className="text-[#475569]">{r.entity_name}</span> },
                { key: 'deskripsi', header: 'Deskripsi', value: (r) => r.description ?? '', render: (r) => <span className="text-[#334155]">{r.description ?? '—'}</span> },
              ]}
            />
          )}
        </div>
      )}

      {tab === 'helpdesk' && canManage && (
        <div className="rounded-xl border border-[#e2e8f0] bg-white p-3">
          {ticketsLoading ? (
            <p className="p-6 text-center text-xs text-[#64748b]">Memuat tiket Helpdesk &amp; WBS…</p>
          ) : (
            <DataTable
              rows={tickets}
              rowKey={(r) => r.id}
              searchPlaceholder="Cari kategori, subjek, atau detail laporan…"
              itemLabel="tiket"
              emptyMessage="Belum ada tiket Helpdesk maupun laporan WBS."
              maxHeight="480px"
              columns={[
                { key: 'waktu', header: 'Tanggal', value: (r) => fmtDateTime(r.createdAt), render: (r) => <span className="text-[#475569] whitespace-nowrap">{fmtDateTime(r.createdAt)}</span> },
                {
                  key: 'jenis',
                  header: 'Jenis',
                  value: (r) => (r.isWhistleblowing ? 'WBS (Anonim)' : 'Helpdesk'),
                  render: (r) => (
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${r.isWhistleblowing ? 'bg-[#fee2e2] text-[#b91c1c]' : 'bg-[#e0f2fe] text-[#0369a1]'}`}>
                      {r.isWhistleblowing ? 'WBS (Anonim)' : 'Helpdesk'}
                    </span>
                  ),
                },
                { key: 'kategori', header: 'Kategori', value: (r) => r.ticketCategory },
                { key: 'subjek', header: 'Subjek', value: (r) => r.subject, render: (r) => <span className="font-semibold text-[#0f172a]">{r.subject}</span> },
                { key: 'status', header: 'Status', value: (r) => r.status },
              ]}
            />
          )}
        </div>
      )}

      {tab === 'compliance' && canManage && (
        <div className="rounded-xl border border-[#e2e8f0] bg-white p-3">
          {complianceLoading ? (
            <p className="p-6 text-center text-xs text-[#64748b]">Memuat kepatuhan SOP…</p>
          ) : (
            <DataTable
              rows={complianceItems}
              rowKey={(r) => String(r.id)}
              searchPlaceholder="Cari kode atau judul SOP…"
              itemLabel="kebijakan"
              emptyMessage="Belum ada data kepatuhan kebijakan/SOP."
              maxHeight="480px"
              columns={[
                { key: 'kode', header: 'Kode', value: (r) => r.documentCode ?? r.document_code ?? '—' },
                { key: 'judul', header: 'Judul Kebijakan', value: (r) => r.title, render: (r) => <span className="font-semibold text-[#0f172a]">{r.title}</span> },
                { key: 'versi', header: 'Versi', value: (r) => r.version ?? '—' },
                {
                  key: 'kepatuhan',
                  header: 'Kepatuhan',
                  value: (r) => {
                    const ack = r.acknowledgedCount ?? r.acknowledged_count ?? 0;
                    const tot = r.totalEmployees ?? r.total_employees ?? 0;
                    return `${ack}/${tot}`;
                  },
                },
              ]}
            />
          )}
        </div>
      )}
    </div>
  );
}
