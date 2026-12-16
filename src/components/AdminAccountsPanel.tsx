import React, { useEffect, useState } from 'react';
import {
  ShieldAlert,
  UserPlus,
  RefreshCw,
  Pencil,
  Trash2,
  Plus,
  Copy,
  Check,
  Ban,
  CheckCircle2,
  Download,
  KeyRound,
} from 'lucide-react';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { AccountRecord, GroupRecord, Profile, UserRole } from '../types/database';
import { ROLE_LABELS, isGlobalRole, isSeniorAdmin } from '../lib/permissions';

interface AdminAccountsPanelProps {
  supabase: SupabaseClient;
  currentAccount: AccountRecord;
  groups: GroupRecord[];
  activeGroup: GroupRecord | null;
  profiles: Profile[];
  onMutated: () => Promise<void>;
}

function generateStrongPassword(length = 10): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  let out = '';
  for (let i = 0; i < length; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function generateLoginFromName(name: string): string {
  const map: Record<string, string> = {
    а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z',
    и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r',
    с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch',
    ы: 'y', э: 'e', ю: 'yu', я: 'ya',
  };
  const base = name
    .toLowerCase()
    .split('')
    .map((ch) => map[ch] ?? (/[a-z0-9]/.test(ch) ? ch : '_'))
    .join('')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 14);
  const suffix = Math.floor(100 + Math.random() * 900);
  return `${base || 'user'}_${suffix}`;
}

function triggerDownload(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const AdminAccountsPanel: React.FC<AdminAccountsPanelProps> = ({
  supabase,
  currentAccount,
  groups,
  activeGroup,
  profiles,
  onMutated,
}) => {
  const isSenior = isSeniorAdmin(currentAccount);
  const canEditAccount = (acc: AccountRecord) => isSenior || !isGlobalRole(acc.role);

  const [accounts, setAccounts] = useState<AccountRecord[]>([]);
  const [filterGroup, setFilterGroup] = useState<string>('all');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [lastCreatedCreds, setLastCreatedCreds] = useState<{ login: string; password: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [issuedPasswords, setIssuedPasswords] = useState<Record<string, string>>({});
  const [bulkProgress, setBulkProgress] = useState<string | null>(null);

  // Создание аккаунта
  const [newName, setNewName] = useState('');
  const [newLogin, setNewLogin] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newGroupId, setNewGroupId] = useState(activeGroup?.id ?? groups[0]?.id ?? '');
  const [newRole, setNewRole] = useState<UserRole>('student');
  const [newCanHw, setNewCanHw] = useState(false);
  const [newCanAtt, setNewCanAtt] = useState(false);
  const [newCanSched, setNewCanSched] = useState(false);

  // Редактирование существующего аккаунта
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editLogin, setEditLogin] = useState('');
  const [editNewPassword, setEditNewPassword] = useState('');
  const [editGroupId, setEditGroupId] = useState('');
  const [editRole, setEditRole] = useState<UserRole>('student');
  const [editCanHw, setEditCanHw] = useState(false);
  const [editCanAtt, setEditCanAtt] = useState(false);
  const [editCanSched, setEditCanSched] = useState(false);
  const [editActive, setEditActive] = useState(true);

  const [newStudentName, setNewStudentName] = useState('');

  useEffect(() => {
    if (!newGroupId && (activeGroup?.id || groups[0]?.id)) {
      setNewGroupId(activeGroup?.id ?? groups[0]?.id ?? '');
    }
  }, [activeGroup?.id, groups, newGroupId]);

  const loadAccounts = async () => {
    const { data } = await supabase.rpc('admin_list_accounts');
    if (data?.ok && Array.isArray(data.accounts)) {
      setAccounts(data.accounts as AccountRecord[]);
    }
  };

  useEffect(() => {
    loadAccounts();
  }, [supabase]);

  const applyRolePreset = (role: UserRole, mode: 'new' | 'edit') => {
    const hw =
      role === 'admin' || role === 'junior_admin' || role === 'headman' || role === 'responsible';
    const att = role === 'admin' || role === 'junior_admin' || role === 'headman';
    const sched = role === 'admin' || role === 'junior_admin' || role === 'headman';
    if (mode === 'new') {
      setNewRole(role);
      setNewCanHw(hw);
      setNewCanAtt(att);
      setNewCanSched(sched);
    } else {
      setEditRole(role);
      setEditCanHw(hw);
      setEditCanAtt(att);
      setEditCanSched(sched);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    setLastCreatedCreds(null);

    const loginTrim = newLogin.trim();
    const passVal = newPassword;

    const { data, error } = await supabase.rpc('admin_create_account', {
      p_login: loginTrim,
      p_password: passVal,
      p_full_name: newName.trim(),
      p_group_id: isGlobalRole(newRole) ? null : newGroupId || null,
      p_role: newRole,
      p_can_manage_homework: newCanHw,
      p_can_mark_attendance: newCanAtt,
      p_can_edit_schedule: newCanSched,
    });

    if (error) {
      setStatusMsg('Ошибка сервера: ' + error.message);
      return;
    }
    if (!data?.ok) {
      setStatusMsg(data?.error || 'Не удалось создать учётную запись');
      return;
    }

    setLastCreatedCreds({ login: loginTrim, password: passVal });
    setIssuedPasswords((prev) => ({ ...prev, [loginTrim]: passVal }));
    setNewName('');
    setNewLogin('');
    setNewPassword('');
    setStatusMsg('Учётная запись создана');
    await loadAccounts();
  };

  const startEdit = (acc: AccountRecord) => {
    if (!canEditAccount(acc)) return;
    setEditingId(acc.id);
    setEditName(acc.full_name);
    setEditLogin(acc.login);
    setEditNewPassword('');
    setEditGroupId(acc.group_id || groups[0]?.id || '');
    setEditRole(acc.role);
    setEditCanHw(acc.can_manage_homework);
    setEditCanAtt(acc.can_mark_attendance);
    setEditCanSched(acc.can_edit_schedule);
    setEditActive(acc.is_active);
    setStatusMsg(null);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingId) return;
    setStatusMsg(null);

    const loginTrim = editLogin.trim();
    const passTrim = editNewPassword.trim();

    const { data, error } = await supabase.rpc('admin_update_account', {
      p_id: editingId,
      p_login: loginTrim,
      p_new_password: passTrim || null,
      p_full_name: editName.trim(),
      p_group_id: isGlobalRole(editRole) ? null : editGroupId || null,
      p_role: editRole,
      p_can_manage_homework: editCanHw,
      p_can_mark_attendance: editCanAtt,
      p_can_edit_schedule: editCanSched,
      p_is_active: editActive,
    });

    if (error) {
      setStatusMsg('Ошибка сервера: ' + error.message);
      return;
    }
    if (!data?.ok) {
      setStatusMsg(data?.error || 'Не удалось обновить аккаунт');
      return;
    }

    if (passTrim) {
      setLastCreatedCreds({ login: loginTrim, password: passTrim });
      setIssuedPasswords((prev) => ({ ...prev, [loginTrim]: passTrim }));
    }
    setEditingId(null);
    setEditNewPassword('');
    setStatusMsg('Учётная запись обновлена');
    await loadAccounts();
  };

  const handleDelete = async (acc: AccountRecord) => {
    if (!canEditAccount(acc)) return;
    if (!window.confirm('Удалить учётную запись навсегда?')) return;
    setStatusMsg(null);
    const { data } = await supabase.rpc('admin_delete_account', { p_id: acc.id });
    if (data?.ok) {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(acc.id);
        return next;
      });
      setStatusMsg('Учётная запись удалена');
      await loadAccounts();
    } else if (data?.error) {
      setStatusMsg(data.error);
    }
  };

  const handleCopyCreds = async () => {
    if (!lastCreatedCreds) return;
    try {
      await navigator.clipboard.writeText(
        `Логин: ${lastCreatedCreds.login}\nПароль: ${lastCreatedCreds.password}`,
      );
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleAddStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeGroup || !newStudentName.trim()) return;
    await supabase.rpc('admin_manage_student', {
      p_action: 'create',
      p_id: null,
      p_group_id: activeGroup.id,
      p_full_name: newStudentName.trim(),
    });
    setNewStudentName('');
    await onMutated();
  };

  const handleDeleteStudent = async (id: string) => {
    if (!window.confirm('Удалить студента из списка посещаемости?')) return;
    await supabase.rpc('admin_manage_student', {
      p_action: 'delete',
      p_id: id,
      p_group_id: null,
      p_full_name: null,
    });
    await onMutated();
  };

  const filteredAccounts = accounts.filter((a) => {
    if (filterGroup === 'all') return true;
    if (filterGroup === 'admins') return isGlobalRole(a.role);
    return a.group_id === filterGroup;
  });

  const editableFiltered = filteredAccounts.filter(canEditAccount);
  const selectedInFilter = editableFiltered.filter((a) => selectedIds.has(a.id));
  const exportTargets = selectedInFilter.length > 0 ? selectedInFilter : editableFiltered;

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAllFiltered = () => {
    setSelectedIds(new Set(editableFiltered.map((a) => a.id)));
  };

  const clearSelection = () => {
    setSelectedIds(new Set());
  };

  const getFileScopeSlug = () => {
    if (selectedInFilter.length > 0) return `vybrano-${selectedInFilter.length}`;
    if (filterGroup === 'all') return 'vse-gruppy';
    if (filterGroup === 'admins') return 'staff';
    const gName = groups.find((g) => g.id === filterGroup)?.name || 'group';
    return gName.toLowerCase().replace(/[^a-zа-яё0-9]+/gi, '-');
  };

  const downloadCredentialsTxt = (
    list: AccountRecord[],
    passwordsMap: Record<string, string>,
  ) => {
    const siteUrl = typeof window !== 'undefined' ? window.location.origin : '';
    const dateStamp = new Date().toISOString().slice(0, 10);

    const byGroup = new Map<string, AccountRecord[]>();
    for (const acc of list) {
      const key =
        acc.group_name ||
        (isGlobalRole(acc.role) ? 'Администрация и тестировщики' : 'Без группы');
      const arr = byGroup.get(key) || [];
      arr.push(acc);
      byGroup.set(key, arr);
    }

    const lines: string[] = [
      `СЕРВИС — ДОСТУПЫ ДЛЯ ВХОДА`,
      `Сайт: ${siteUrl}`,
      `Выгружено: ${new Date().toLocaleString('ru-RU')}`,
      `Участников: ${list.length}`,
      '',
    ];

    for (const [groupLabel, items] of byGroup.entries()) {
      lines.push(`==================== ${groupLabel} ====================`);
      items
        .sort((a, b) => a.full_name.localeCompare(b.full_name, 'ru'))
        .forEach((acc, idx) => {
          const pass = passwordsMap[acc.login];
          lines.push(`${idx + 1}. ${acc.full_name} (${ROLE_LABELS[acc.role] || acc.role})`);
          lines.push(`   Логин:  ${acc.login}`);
          lines.push(
            `   Пароль: ${pass || '[скрыт в БД — нажмите «Выдать новые пароли»]'}`,
          );
          if (!acc.is_active) lines.push('   Статус: ОТКЛЮЧЁН');
          lines.push('');
        });
    }

    triggerDownload(
      `dostupy-${getFileScopeSlug()}-${dateStamp}.txt`,
      lines.join('\r\n'),
      'text/plain;charset=utf-8',
    );
  };

  const downloadCredentialsCsv = (
    list: AccountRecord[],
    passwordsMap: Record<string, string>,
  ) => {
    const dateStamp = new Date().toISOString().slice(0, 10);
    const header = ['Группа', 'ФИО', 'Роль', 'Логин', 'Пароль', 'Статус'];
    const rows = [...list]
      .sort((a, b) => {
        const gA = a.group_name || '';
        const gB = b.group_name || '';
        if (gA !== gB) return gA.localeCompare(gB, 'ru');
        return a.full_name.localeCompare(b.full_name, 'ru');
      })
      .map((acc) => [
        acc.group_name || (isGlobalRole(acc.role) ? 'Администрация и тестеры' : 'Без группы'),
        acc.full_name,
        ROLE_LABELS[acc.role] || acc.role,
        acc.login,
        passwordsMap[acc.login] || '[скрыт в БД]',
        acc.is_active ? 'Активен' : 'Отключён',
      ]);

    const esc = (v: string) => `"${String(v).replace(/"/g, '""')}"`;
    const csv =
      '\uFEFF' + [header, ...rows].map((r) => r.map(esc).join(';')).join('\r\n');

    triggerDownload(
      `dostupy-${getFileScopeSlug()}-${dateStamp}.csv`,
      csv,
      'text/csv;charset=utf-8',
    );
  };

  const handleBulkResetAndExport = async () => {
    const targets = exportTargets.filter(
      (a) => a.id !== currentAccount.id && canEditAccount(a),
    );
    if (targets.length === 0) {
      setStatusMsg('Нет подходящих аккаунтов для сброса.');
      return;
    }

    const ok = window.confirm(
      `Сгенерировать НОВЫЕ пароли для ${targets.length} учётных записей и сразу скачать файл для раздачи?\n\nСтарые пароли этих участников перестанут работать.`,
    );
    if (!ok) return;

    setStatusMsg(null);
    const updatedMap: Record<string, string> = { ...issuedPasswords };
    let successCount = 0;
    let failCount = 0;

    for (let i = 0; i < targets.length; i++) {
      const acc = targets[i];
      setBulkProgress(`Обновление паролей: ${i + 1} / ${targets.length}...`);
      const freshPass = generateStrongPassword(10);

      const { data, error } = await supabase.rpc('admin_update_account', {
        p_id: acc.id,
        p_login: acc.login,
        p_new_password: freshPass,
        p_full_name: acc.full_name,
        p_group_id: isGlobalRole(acc.role) ? null : acc.group_id || null,
        p_role: acc.role,
        p_can_manage_homework: acc.can_manage_homework,
        p_can_mark_attendance: acc.can_mark_attendance,
        p_can_edit_schedule: acc.can_edit_schedule,
        p_is_active: acc.is_active,
      });

      if (!error && data?.ok) {
        updatedMap[acc.login] = freshPass;
        successCount++;
      } else {
        failCount++;
      }
    }

    setBulkProgress(null);
    setIssuedPasswords(updatedMap);
    downloadCredentialsTxt(targets, updatedMap);

    setStatusMsg(
      failCount > 0
        ? `Выданы новые пароли: ${successCount}, ошибок: ${failCount}. Файл TXT скачан.`
        : `Выданы новые пароли для ${successCount} учётных записей. Файл TXT скачан.`,
    );
    await loadAccounts();
  };

  const permBtn = (active: boolean) =>
    `touch-target px-2 py-2 rounded-lg text-xs font-semibold border ${
      active
        ? 'bg-accent text-white border-accent-bright'
        : 'bg-bg-elevated text-ink-secondary border-line'
    }`;

  return (
    <section className="p-4 rounded-xl bg-bg-surface border border-accent space-y-5">
      <div className="flex items-center gap-2">
        <ShieldAlert size={20} className="text-accent-bright shrink-0" />
        <div>
          <h2 className="text-base font-bold text-ink-primary">
            Администрирование учётных записей
          </h2>
          <p className="text-xs text-ink-secondary">
            {isSenior
              ? 'Полный доступ: создание любых ролей (включая младших админов и тестировщиков), смена паролей и выгрузка'
              : 'Младший админ: управление учётками студентов, ответственных и старост'}
          </p>
        </div>
      </div>

      {statusMsg && (
        <div className="p-2.5 rounded-lg bg-bg-elevated border border-accent text-xs text-ink-primary">
          {statusMsg}
        </div>
      )}

      {lastCreatedCreds && (
        <div className="p-3 rounded-lg bg-accent-muted border border-accent space-y-2">
          <div className="text-xs font-bold text-ink-primary">
            Новые данные для входа (передайте пользователю):
          </div>
          <div className="text-xs font-mono text-ink-primary">
            Логин: <span className="font-bold">{lastCreatedCreds.login}</span> • Пароль:{' '}
            <span className="font-bold">{lastCreatedCreds.password}</span>
          </div>
          <button
            type="button"
            onClick={handleCopyCreds}
            className="px-3 py-1.5 rounded-lg bg-bg-surface border border-line text-xs font-semibold text-ink-primary inline-flex items-center gap-1.5"
          >
            {copied ? <Check size={14} /> : <Copy size={14} />}
            <span>{copied ? 'Скопировано' : 'Скопировать логин и пароль'}</span>
          </button>
        </div>
      )}

      {/* 1. Форма создания новой учётной записи */}
      <form onSubmit={handleCreate} className="p-3.5 rounded-lg bg-bg-primary border border-line space-y-2.5">
        <h3 className="text-sm font-bold text-ink-primary flex items-center gap-1.5">
          <UserPlus size={16} className="text-accent-bright" />
          <span>Создать учётную запись</span>
        </h3>

        <input
          type="text"
          required
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="ФИО пользователя"
          className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-bg-elevated border border-line text-ink-primary"
        />

        <div className="flex gap-1.5">
          <input
            type="text"
            required
            autoCapitalize="none"
            value={newLogin}
            onChange={(e) => setNewLogin(e.target.value)}
            placeholder="Логин"
            className="flex-1 min-h-[44px] px-3 py-2 rounded-lg bg-bg-elevated border border-line text-ink-primary"
          />
          <button
            type="button"
            onClick={() => setNewLogin(generateLoginFromName(newName))}
            title="Сгенерировать логин"
            className="touch-target px-3 rounded-lg bg-bg-elevated border border-line text-xs font-semibold text-ink-secondary shrink-0 flex items-center gap-1"
          >
            <RefreshCw size={14} />
            <span>Логин</span>
          </button>
        </div>

        <div className="flex gap-1.5">
          <input
            type="text"
            required
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Пароль (от 4 символов)"
            className="flex-1 min-h-[44px] px-3 py-2 rounded-lg bg-bg-elevated border border-line text-ink-primary"
          />
          <button
            type="button"
            onClick={() => setNewPassword(generateStrongPassword(10))}
            title="Сгенерировать надёжный пароль"
            className="touch-target px-3 rounded-lg bg-bg-elevated border border-line text-xs font-semibold text-ink-secondary shrink-0 flex items-center gap-1"
          >
            <RefreshCw size={14} />
            <span>Пароль</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <select
            value={newRole}
            onChange={(e) => applyRolePreset(e.target.value as UserRole, 'new')}
            className="w-full min-h-[44px] px-2 py-2 rounded-lg bg-bg-elevated border border-line text-ink-primary"
          >
            <option value="student">Студент</option>
            <option value="responsible">Ответственный</option>
            <option value="headman">Староста</option>
            {isSenior && <option value="tester">Тестировщик</option>}
            {isSenior && <option value="junior_admin">Младший админ</option>}
            {isSenior && <option value="admin">Старший админ</option>}
          </select>

          {!isGlobalRole(newRole) && (
            <select
              value={newGroupId}
              onChange={(e) => setNewGroupId(e.target.value)}
              className="w-full min-h-[44px] px-2 py-2 rounded-lg bg-bg-elevated border border-line text-ink-primary"
            >
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          )}
        </div>

        {!isGlobalRole(newRole) && (
          <div className="grid grid-cols-3 gap-1.5">
            <button type="button" onClick={() => setNewCanHw(!newCanHw)} className={permBtn(newCanHw)}>
              ДЗ
            </button>
            <button type="button" onClick={() => setNewCanAtt(!newCanAtt)} className={permBtn(newCanAtt)}>
              Пропуски
            </button>
            <button type="button" onClick={() => setNewCanSched(!newCanSched)} className={permBtn(newCanSched)}>
              Расписание
            </button>
          </div>
        )}

        <button
          type="submit"
          className="w-full touch-target py-2.5 rounded-lg bg-accent hover:bg-accent-bright text-white font-semibold text-sm"
        >
          Создать аккаунт
        </button>
      </form>

      {/* 2. Список всех учётных записей */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h3 className="text-sm font-bold text-ink-primary">
            Учётные записи ({filteredAccounts.length})
          </h3>
          <select
            value={filterGroup}
            onChange={(e) => {
              setFilterGroup(e.target.value);
              setSelectedIds(new Set());
            }}
            className="min-h-[38px] px-2.5 py-1 rounded-lg bg-bg-elevated border border-line text-xs text-ink-primary"
          >
            <option value="all">Все группы</option>
            <option value="admins">Админы и тестеры</option>
            {groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        </div>

        {/* Панель выгрузки логинов и паролей */}
        <div className="p-3 rounded-lg bg-bg-primary border border-line space-y-2.5">
          <div className="flex items-center justify-between gap-2 flex-wrap text-xs">
            <span className="text-ink-secondary">
              Для выгрузки:{' '}
              <span className="text-ink-primary font-semibold">
                {selectedInFilter.length > 0
                  ? `выбрано ${selectedInFilter.length}`
                  : `вся доступная выборка (${editableFiltered.length})`}
              </span>
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={selectAllFiltered}
                disabled={editableFiltered.length === 0}
                className="px-2 py-1 rounded bg-bg-elevated border border-line text-[11px] font-semibold text-ink-secondary disabled:opacity-50"
              >
                Выбрать всех
              </button>
              {selectedInFilter.length > 0 && (
                <button
                  type="button"
                  onClick={clearSelection}
                  className="px-2 py-1 rounded bg-bg-elevated border border-line text-[11px] font-semibold text-accent-bright"
                >
                  Снять ({selectedInFilter.length})
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={exportTargets.length === 0 || Boolean(bulkProgress)}
              onClick={() => downloadCredentialsTxt(exportTargets, issuedPasswords)}
              className="touch-target px-3 py-2 rounded-lg bg-bg-elevated border border-line text-xs font-semibold text-ink-primary flex items-center gap-1.5 disabled:opacity-50"
            >
              <Download size={14} />
              <span>Скачать TXT</span>
            </button>
            <button
              type="button"
              disabled={exportTargets.length === 0 || Boolean(bulkProgress)}
              onClick={() => downloadCredentialsCsv(exportTargets, issuedPasswords)}
              className="touch-target px-3 py-2 rounded-lg bg-bg-elevated border border-line text-xs font-semibold text-ink-primary flex items-center gap-1.5 disabled:opacity-50"
            >
              <Download size={14} />
              <span>Скачать CSV</span>
            </button>
            <button
              type="button"
              disabled={exportTargets.length === 0 || Boolean(bulkProgress)}
              onClick={handleBulkResetAndExport}
              className="touch-target px-3 py-2 rounded-lg bg-accent-muted border border-accent text-xs font-semibold text-accent-bright flex items-center gap-1.5 disabled:opacity-50"
            >
              <KeyRound size={14} />
              <span>{bulkProgress || 'Выдать новые пароли и скачать TXT'}</span>
            </button>
          </div>
        </div>

        <div className="space-y-2">
          {filteredAccounts.map((acc) => {
            const editable = canEditAccount(acc);
            const isSelected = selectedIds.has(acc.id);
            const hasSessionPass = Boolean(issuedPasswords[acc.login]);

            return (
              <div
                key={acc.id}
                className={`p-3 rounded-lg bg-bg-primary border space-y-2 ${
                  isSelected ? 'border-accent' : 'border-line'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5 min-w-0">
                    {editable && (
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelect(acc.id)}
                        aria-label={`Выбрать ${acc.full_name}`}
                        className="mt-1 w-4 h-4 accent-red-600 shrink-0 cursor-pointer"
                      />
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-semibold text-sm text-ink-primary truncate">
                          {acc.full_name}
                        </span>
                        {hasSessionPass && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/40">
                            Пароль готов к выгрузке
                          </span>
                        )}
                        {!acc.is_active && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-accent-muted text-accent-bright">
                            Отключён
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-ink-secondary">
                        Логин: <span className="text-ink-primary font-mono">{acc.login}</span> •{' '}
                        {ROLE_LABELS[acc.role] || acc.role}
                        {acc.group_name ? ` • ${acc.group_name}` : ''}
                      </div>
                      {!isGlobalRole(acc.role) && (
                        <div className="text-[11px] text-ink-muted mt-0.5">
                          Права:{' '}
                          {[
                            acc.can_manage_homework && 'ДЗ',
                            acc.can_mark_attendance && 'Пропуски',
                            acc.can_edit_schedule && 'Расписание',
                          ]
                            .filter(Boolean)
                            .join(', ') || 'Только просмотр'}
                        </div>
                      )}
                    </div>
                  </div>

                  {editable && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => (editingId === acc.id ? setEditingId(null) : startEdit(acc))}
                        className="touch-target flex items-center justify-center rounded-lg bg-bg-elevated border border-line text-ink-primary"
                        aria-label="Редактировать аккаунт"
                      >
                        <Pencil size={15} />
                      </button>
                      {acc.id !== currentAccount.id && (
                        <button
                          type="button"
                          onClick={() => handleDelete(acc)}
                          className="touch-target flex items-center justify-center rounded-lg bg-bg-elevated border border-line text-accent-bright"
                          aria-label="Удалить аккаунт"
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {editingId === acc.id && editable && (
                  <form onSubmit={handleSaveEdit} className="space-y-2.5 pt-2.5 border-t border-line">
                    <input
                      type="text"
                      required
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      placeholder="ФИО"
                      className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-bg-elevated border border-line text-ink-primary"
                    />
                    <input
                      type="text"
                      required
                      autoCapitalize="none"
                      value={editLogin}
                      onChange={(e) => setEditLogin(e.target.value)}
                      placeholder="Логин"
                      className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-bg-elevated border border-line text-ink-primary"
                    />
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={editNewPassword}
                        onChange={(e) => setEditNewPassword(e.target.value)}
                        placeholder="Новый пароль (пусто = не менять)"
                        className="flex-1 min-h-[44px] px-3 py-2 rounded-lg bg-bg-elevated border border-line text-ink-primary"
                      />
                      <button
                        type="button"
                        onClick={() => setEditNewPassword(generateStrongPassword(10))}
                        className="touch-target px-3 rounded-lg bg-bg-elevated border border-line text-xs font-semibold text-ink-secondary shrink-0"
                      >
                        Сгенер.
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={editRole}
                        onChange={(e) => applyRolePreset(e.target.value as UserRole, 'edit')}
                        disabled={acc.id === currentAccount.id}
                        className="w-full min-h-[44px] px-2 py-2 rounded-lg bg-bg-elevated border border-line text-ink-primary disabled:opacity-50"
                      >
                        <option value="student">Студент</option>
                        <option value="responsible">Ответственный</option>
                        <option value="headman">Староста</option>
                        {isSenior && <option value="tester">Тестировщик</option>}
                        {isSenior && <option value="junior_admin">Младший админ</option>}
                        {isSenior && <option value="admin">Старший админ</option>}
                      </select>

                      {!isGlobalRole(editRole) && (
                        <select
                          value={editGroupId}
                          onChange={(e) => setEditGroupId(e.target.value)}
                          className="w-full min-h-[44px] px-2 py-2 rounded-lg bg-bg-elevated border border-line text-ink-primary"
                        >
                          {groups.map((g) => (
                            <option key={g.id} value={g.id}>
                              {g.name}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>

                    {!isGlobalRole(editRole) && (
                      <div className="grid grid-cols-3 gap-1.5">
                        <button type="button" onClick={() => setEditCanHw(!editCanHw)} className={permBtn(editCanHw)}>
                          ДЗ
                        </button>
                        <button type="button" onClick={() => setEditCanAtt(!editCanAtt)} className={permBtn(editCanAtt)}>
                          Пропуски
                        </button>
                        <button type="button" onClick={() => setEditCanSched(!editCanSched)} className={permBtn(editCanSched)}>
                          Расписание
                        </button>
                      </div>
                    )}

                    {acc.id !== currentAccount.id && (
                      <button
                        type="button"
                        onClick={() => setEditActive(!editActive)}
                        className={`w-full touch-target px-3 py-2 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 ${
                          editActive
                            ? 'bg-bg-elevated border-line text-ink-primary'
                            : 'bg-accent-muted border-accent text-accent-bright'
                        }`}
                      >
                        {editActive ? <CheckCircle2 size={14} /> : <Ban size={14} />}
                        <span>
                          {editActive
                            ? 'Аккаунт активен (нажмите, чтобы отключить)'
                            : 'Аккаунт отключён (нажмите, чтобы включить)'}
                        </span>
                      </button>
                    )}

                    <div className="flex gap-2">
                      <button
                        type="submit"
                        className="flex-1 touch-target py-2 rounded-lg bg-accent text-white text-sm font-semibold"
                      >
                        Сохранить
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="touch-target px-4 py-2 rounded-lg bg-bg-elevated border border-line text-sm text-ink-secondary"
                      >
                        Отмена
                      </button>
                    </div>
                  </form>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. Список студентов для журнала посещаемости текущей группы */}
      {activeGroup && (
        <div className="space-y-2.5 pt-3 border-t border-line">
          <h3 className="text-sm font-bold text-ink-primary">
            Список студентов в журнале ({activeGroup.name})
          </h3>
          <form onSubmit={handleAddStudent} className="flex gap-2">
            <input
              type="text"
              required
              value={newStudentName}
              onChange={(e) => setNewStudentName(e.target.value)}
              placeholder="ФИО студента..."
              className="flex-1 min-h-[44px] px-3 py-2 rounded-lg bg-bg-elevated border border-line text-ink-primary"
            />
            <button
              type="submit"
              className="touch-target px-3 py-2 rounded-lg bg-accent text-white font-semibold text-sm flex items-center gap-1 shrink-0"
            >
              <Plus size={16} />
              <span>Добавить</span>
            </button>
          </form>

          <div className="space-y-1.5 max-h-56 overflow-y-auto">
            {profiles.map((st) => (
              <div
                key={st.id}
                className="px-3 py-2 rounded-lg bg-bg-primary border border-line flex items-center justify-between gap-2"
              >
                <span className="text-sm text-ink-primary truncate">{st.full_name}</span>
                <button
                  type="button"
                  onClick={() => handleDeleteStudent(st.id)}
                  className="touch-target flex items-center justify-center rounded-lg bg-bg-elevated border border-line text-accent-bright shrink-0"
                  aria-label="Удалить студента"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
