import { useEffect, useMemo, useRef, useState } from 'react';
import {
  createContentTeam,
  createRole,
  createUser,
  deleteContentTeam,
  deleteRole,
  deleteUser,
  fetchContentTeams,
  fetchRoles,
  fetchUsers,
  fetchUserBookings,
  unassignUserBookings,
  updateContentTeam,
  updateRole,
  updateUser,
} from '../../../lib/api';
import { useI18n } from '../../../lib/language';
import { isAdminSession } from '../../../lib/session';
import { useSession } from '../../../lib/useSession';
import {
  PAGE_SIZE,
  fallbackRoles,
  initialForm,
} from '../constants';
import { createInitialForm } from '../utils/employeeUtils';

const emptyRoleForm = () => ({ key: '', label: '', description: '', permissions: [], isSystem: false });

export const useEmployeeManagement = () => {
  const { t } = useI18n();
  const session = useSession();
  const isAdmin = isAdminSession(session);
  const [users, setUsers] = useState([]);
  const [roles, setRoles] = useState(fallbackRoles);
  const [teams, setTeams] = useState([]);
  const [form, setForm] = useState(initialForm);
  const [editingUser, setEditingUser] = useState(null);
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [teamForm, setTeamForm] = useState({ name: '' });
  const [editingTeamId, setEditingTeamId] = useState(null);
  const [isTeamEditorOpen, setIsTeamEditorOpen] = useState(false);
  const [teamSaving, setTeamSaving] = useState(false);
  const [teamSaveStatus, setTeamSaveStatus] = useState('idle');
  const teamSaveStatusTimer = useRef(null);
  const [teamError, setTeamError] = useState('');
  const [roleForm, setRoleForm] = useState(emptyRoleForm);
  const [createRoleForm, setCreateRoleForm] = useState(emptyRoleForm);
  const [renameRoleForm, setRenameRoleForm] = useState(null);
  const [editingRoleKey, setEditingRoleKey] = useState(null);
  const [isRoleCreateOpen, setIsRoleCreateOpen] = useState(false);
  const [roleSaving, setRoleSaving] = useState(false);
  const [roleError, setRoleError] = useState('');
  const [createRoleError, setCreateRoleError] = useState('');
  const [renameRoleError, setRenameRoleError] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [roleFilter, setRoleFilter] = useState('all');
  const [teamFilter, setTeamFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [togglingId, setTogglingId] = useState(null);
  const [error, setError] = useState('');
  const [queryInput, setQueryInput] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(PAGE_SIZE);
  const [sortConfig, setSortConfig] = useState({ key: 'name', direction: 'asc' });
  const [attributionStatus, setAttributionStatus] = useState({});
  const attributionStatusTimers = useRef(new Map());
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [confirm, setConfirm] = useState(null);
  const [confirmPending, setConfirmPending] = useState(false);
  const [toast, setToast] = useState(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bookingDrawerUser, setBookingDrawerUser] = useState(null);
  const [userBookings, setUserBookings] = useState([]);
  const [userBookingsLoading, setUserBookingsLoading] = useState(false);
  const [userBookingsError, setUserBookingsError] = useState('');
  const [userBookingsBusy, setUserBookingsBusy] = useState(false);
  const [targetReassignStaffId, setTargetReassignStaffId] = useState('');
  
  const loadData = async (signal) => {
    const [loadedUsers, loadedRoles, loadedTeams] = await Promise.all([
      fetchUsers(signal),
      fetchRoles(signal),
      fetchContentTeams(signal),
    ]);
    setUsers(loadedUsers);
    setRoles(loadedRoles);
    setTeams(loadedTeams);
  };
  
  const roleOptions = roles.map((role) => role.key);
  const getRoleLabel = (key) => roles.find((role) => role.key === key)?.label || key;
  const savedRole = roles.find((role) => role.key === editingRoleKey);
  const savedRolePermissions = savedRole?.permissions || [];
  const roleHasChanges = Boolean(savedRole && (
    savedRolePermissions.length !== roleForm.permissions.length
    || roleForm.permissions.some((permission) => !savedRolePermissions.includes(permission))
  ));
  
  useEffect(() => {
    const controller = new AbortController();
  
    const load = async () => {
      try {
        setLoading(true);
        setError('');
        await loadData(controller.signal);
      } catch (err) {
        if (err.name !== 'AbortError') {
          setError(err.message || t('users.loadError'));
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };
  
    load();
  
    return () => controller.abort();
  }, [t]);
  
  useEffect(() => {
    if (!isEditorOpen) return undefined;
  
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setIsEditorOpen(false);
        setEditingUser(null);
        setForm(initialForm);
        setError('');
      }
    };
  
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isEditorOpen]);

  useEffect(() => {
    if (!isTeamEditorOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !teamSaving) {
        setIsTeamEditorOpen(false);
        setEditingTeamId(null);
        setTeamForm({ name: '' });
        setTeamError('');
        setTeamSaveStatus('idle');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isTeamEditorOpen, teamSaving]);
  
  useEffect(() => () => {
    attributionStatusTimers.current.forEach((timer) => window.clearTimeout(timer));
    if (teamSaveStatusTimer.current) window.clearTimeout(teamSaveStatusTimer.current);
  }, []);
  
  useEffect(() => {
    setCurrentPage(1);
  }, [pageSize, queryInput, roleFilter, statusFilter, teamFilter]);
  
  useEffect(() => {
    if (!confirm) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setConfirm(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [confirm]);
  
  const activeUsers = useMemo(() => users.filter((user) => user.is_active !== false), [users]);
  const disabledUsers = useMemo(() => users.filter((user) => user.is_active === false), [users]);
  const rows = useMemo(() => {
    if (statusFilter === 'active') return activeUsers;
    if (statusFilter === 'disabled') return disabledUsers;
    return users;
  }, [statusFilter, activeUsers, disabledUsers, users]);
  
  const getUserAttributions = (user) => {
    if (Array.isArray(user?.content_attributions) && user.content_attributions.length) {
      return user.content_attributions;
    }
    return user?.content_attribution ? [user.content_attribution] : [];
  };

  const filteredRows = useMemo(() => {
    const rawQuery = queryInput.trim().toLowerCase();
    const foldedQuery = rawQuery.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

    return rows.filter((user) => {
      const matchesRole = roleFilter === 'all' || user.role === roleFilter;
      const attributions = getUserAttributions(user);
      const userTeamIds = attributions
        .map((attr) => String(attr?.team_id || attr?.team?.id || ''))
        .filter(Boolean);
      const matchesTeam = teamFilter === 'all'
        || (teamFilter === 'unassigned' ? userTeamIds.length === 0 : userTeamIds.includes(teamFilter));

      const teamNames = attributions
        .map((attr) => attr?.team?.name || teams.find((item) => String(item.id) === String(attr?.team_id || ''))?.name || '')
        .filter(Boolean);
      const allHashtags = attributions.flatMap((attr) => (Array.isArray(attr?.hashtags) ? attr.hashtags : []));

      const matchesQuery = !rawQuery
        || [
          user.name,
          user.email,
          ...teamNames,
          ...allHashtags,
        ]
          .filter(Boolean)
          .some((value) => {
            const str = String(value).toLowerCase();
            const foldedStr = str.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
            return str.includes(rawQuery) || foldedStr.includes(foldedQuery);
          });

      return matchesRole && matchesTeam && matchesQuery;
    });
  }, [queryInput, roleFilter, rows, teamFilter, teams]);
  
  const activeFilters = Number(Boolean(queryInput.trim()))
    + Number(statusFilter !== 'all')
    + Number(roleFilter !== 'all')
    + Number(teamFilter !== 'all');
  
  const sortedRows = useMemo(() => {
    const getSortValue = (user) => {
      if (sortConfig.key === 'role') return roles.find((role) => role.key === user.role)?.label || user.role;
      if (sortConfig.key === 'status') return user.is_active === false ? 0 : 1;
      if (sortConfig.key === 'team') {
        return getUserAttributions(user)
          .map((attr) => attr?.team?.name || teams.find((team) => String(team.id) === String(attr?.team_id || ''))?.name || '')
          .filter(Boolean)
          .join(', ');
      }
      return user.name || user.email || '';
    };

    return [...filteredRows].sort((left, right) => {
      const leftValue = getSortValue(left);
      const rightValue = getSortValue(right);
      const comparison = typeof leftValue === 'number'
        ? leftValue - rightValue
        : String(leftValue).localeCompare(String(rightValue), 'vi', { sensitivity: 'base' });
      return sortConfig.direction === 'asc' ? comparison : -comparison;
    });
  }, [filteredRows, roles, sortConfig, teams]);

  const totalPages = Math.max(1, Math.ceil(sortedRows.length / pageSize));
  const pageRows = useMemo(() => {
    const page = Math.min(currentPage, totalPages);
    return sortedRows.slice((page - 1) * pageSize, page * pageSize);
  }, [currentPage, pageSize, sortedRows, totalPages]);
  
  const pageSelectedCount = pageRows.filter((user) => selectedIds.has(user.id)).length;
  const allPageSelected = pageRows.length > 0 && pageSelectedCount === pageRows.length;
  const selectAllRef = useRef(null);
  
  useEffect(() => {
    setCurrentPage((page) => Math.min(page, totalPages));
  }, [totalPages]);
  
  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = pageSelectedCount > 0 && !allPageSelected;
    }
  }, [allPageSelected, pageSelectedCount]);
  
  const toggleSelect = (userId) => {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(userId)) next.delete(userId);
      else next.add(userId);
      return next;
    });
  };
  
  const toggleSelectAll = () => {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (allPageSelected) pageRows.forEach((user) => next.delete(user.id));
      else pageRows.forEach((user) => next.add(user.id));
      return next;
    });
  };

  const toggleSort = (key) => {
    setSortConfig((current) => ({
      key,
      direction: current.key === key && current.direction === 'asc' ? 'desc' : 'asc',
    }));
    setCurrentPage(1);
  };
  
  const showToast = (message, status = 'success') => {
    const id = Date.now();
    setToast({ message, status, id });
    window.setTimeout(() => {
      setToast((current) => (current?.id === id ? null : current));
    }, 3200);
  };
  
  const runBulk = async (apply, successMessage) => {
    const ids = [...selectedIds];
    if (!ids.length) return;
    setBulkBusy(true);
    try {
      await Promise.all(ids.map((id) => apply(id)));
      await loadData();
      setSelectedIds(new Set());
      showToast(successMessage);
    } catch (err) {
      const message = err.message || 'Thao tác hàng loạt thất bại.';
      setError(message);
      showToast(message, 'error');
    } finally {
      setBulkBusy(false);
    }
  };
  
  const bulkChangeRole = (role) => {
    if (!role) return;
    runBulk((userId) => updateUser(userId, { role }), t('users.bulkRoleDone', { count: selectedIds.size }));
  };
  
  const bulkAssignTeam = (teamId) => {
    if (!teamId) return;
    runBulk((userId) => {
      const user = users.find((item) => item.id === userId);
      return updateUser(userId, {
        content_team_id: teamId === 'unassigned' ? null : teamId,
        content_hashtags: (user?.content_attribution?.hashtags || []).join(', '),
      });
    }, t('users.bulkTeamDone', { count: selectedIds.size }));
  };
  
  const confirmBulkDelete = () => {
    const count = selectedIds.size;
    setConfirm({
      title: t('users.bulkDeleteTitle', { count }),
      message: t('users.bulkDeleteMessage', { count }),
      confirmLabel: t('users.delete'),
      bookingAction: 'keep',
      onConfirm: (bookingAction) => runBulk((userId) => deleteUser(userId, { bookingAction }), t('users.bulkDeleteDone', { count })),
    });
  };
  
  const runConfirm = async () => {
    const action = confirm?.onConfirm;
    if (!action) return;
    setConfirmPending(true);
    try {
      await action(confirm.bookingAction);
    } finally {
      setConfirmPending(false);
      setConfirm(null);
    }
  };
  
  const openCreateModal = () => {
    setError('');
    setEditingUser(null);
    setForm(createInitialForm());
    setIsEditorOpen(true);
  };
  
  const resetRoleForm = () => {
    setEditingRoleKey(null);
    setRoleForm(emptyRoleForm());
    setRoleError('');
  };

  const openRoleCreate = () => {
    setCreateRoleForm(emptyRoleForm());
    setCreateRoleError('');
    setIsRoleCreateOpen(true);
  };

  const closeRoleCreate = () => {
    if (roleSaving) return;
    setIsRoleCreateOpen(false);
  };

  const openRoleRename = (role) => {
    setRenameRoleError('');
    setRenameRoleForm({ key: role.key, label: role.label, originalLabel: role.label });
  };

  const closeRoleRename = () => {
    if (!roleSaving) setRenameRoleForm(null);
  };
  
  const closeTeamEditor = () => {
    if (teamSaveStatusTimer.current) window.clearTimeout(teamSaveStatusTimer.current);
    setIsTeamEditorOpen(false);
    setEditingTeamId(null);
    setTeamForm({ name: '' });
    setTeamError('');
    setTeamSaveStatus('idle');
  };

  const openTeamCreate = () => {
    closeTeamEditor();
    setIsTeamEditorOpen(true);
  };
  
  const editTeam = (team) => {
    if (teamSaveStatusTimer.current) window.clearTimeout(teamSaveStatusTimer.current);
    setEditingTeamId(team.id);
    setTeamForm({ name: team.name });
    setTeamError('');
    setTeamSaveStatus('idle');
    setIsTeamEditorOpen(false);
  };
  
  const handleTeamSubmit = async (event) => {
    event.preventDefault();
    const wasEditing = Boolean(editingTeamId);
    if (teamSaveStatusTimer.current) window.clearTimeout(teamSaveStatusTimer.current);
    try {
      setTeamSaving(true);
      setTeamSaveStatus('saving');
      setTeamError('');
      const payload = { name: teamForm.name.trim() };
      if (editingTeamId) await updateContentTeam(editingTeamId, payload);
      else await createContentTeam(payload);
      await loadData();
      setEditingTeamId(null);
      setTeamForm({ name: '' });
      setIsTeamEditorOpen(false);
      setTeamSaveStatus('saved');
      teamSaveStatusTimer.current = window.setTimeout(() => setTeamSaveStatus('idle'), 2400);
      showToast(wasEditing ? 'Đã cập nhật team' : 'Đã tạo team');
    } catch (err) {
      const message = err.message || 'Không lưu được team.';
      setTeamSaveStatus('error');
      setTeamError(message);
      showToast(message, 'error');
    } finally {
      setTeamSaving(false);
    }
  };
  
  const handleDeleteTeam = (team) => {
    setConfirm({
      title: 'Xóa team?',
      message: `Xóa team ${team.name}? Nhân viên trong team sẽ chuyển về Chưa có team.`,
      confirmLabel: t('users.delete'),
      onConfirm: async () => {
        try {
          setTeamError('');
          await deleteContentTeam(team.id);
          await loadData();
          if (teamFilter === String(team.id)) setTeamFilter('all');
          closeTeamEditor();
          showToast(`Đã xóa team ${team.name}`);
        } catch (err) {
          const message = err.message || 'Không xóa được team.';
          setTeamError(message);
          showToast(message, 'error');
        }
      },
    });
  };
  
  const editRole = (role) => {
    if (editingRoleKey === role.key) return;
    setEditingRoleKey(role.key);
    setRoleForm({
      permissions: role.permissions || [],
      isSystem: Boolean(role.is_system),
    });
    setRoleError('');
  };
  
  const toggleRolePermission = (key, checked, { creating = false } = {}) => {
    const setDraft = creating ? setCreateRoleForm : setRoleForm;
    const requiredView = {
      'shop.affiliate.invite': 'shop.affiliate.discovery.view',
      'shop.affiliate.message': 'shop.affiliate.discovery.view',
      'shop.bookings.manage': 'shop.bookings.video.view',
    }[key];
    const dependentActions = {
      'shop.affiliate.discovery.view': ['shop.affiliate.invite', 'shop.affiliate.message'],
      'shop.bookings.video.view': ['shop.bookings.manage'],
    }[key] || [];
    setDraft((current) => {
      if (current.isSystem) return current;
      const additions = requiredView ? [key, requiredView] : [key];
      return {
        ...current,
        permissions: checked
          ? [...new Set([...current.permissions, ...additions])]
          : current.permissions.filter((permission) => permission !== key && !dependentActions.includes(permission)),
      };
    });
  };
  
  const handleRoleSubmit = async (event, { creating = false } = {}) => {
    event.preventDefault();
    if (roleSaving || (!creating && (!editingRoleKey || !roleHasChanges))) return;
    const draft = creating ? createRoleForm : roleForm;
    const setDraftError = creating ? setCreateRoleError : setRoleError;
    try {
      setRoleSaving(true);
      setDraftError('');
      if (creating) {
        await createRole({
          key: draft.key.trim().toLowerCase(), label: draft.label.trim(),
          description: draft.description.trim(), permissions: draft.permissions,
        });
        setRoles(await fetchRoles());
        setIsRoleCreateOpen(false);
      } else {
        const updatedRole = await updateRole(editingRoleKey, { permissions: draft.permissions });
        setRoles((current) => current.map((role) => role.key === updatedRole.key ? updatedRole : role));
        setRoleForm((current) => ({ ...current, permissions: updatedRole.permissions }));
      }
      showToast(t('users.roleSavedToast'));
    } catch (err) {
      const message = err.message || t('users.roleSaveError');
      setDraftError(message);
      showToast(message, 'error');
    } finally {
      setRoleSaving(false);
    }
  };

  const handleRoleRename = async (event) => {
    event.preventDefault();
    const label = renameRoleForm?.label.trim();
    if (roleSaving || !label || label === renameRoleForm.originalLabel) return;
    setRoleSaving(true);
    setRenameRoleError('');
    try {
      const updatedRole = await updateRole(renameRoleForm.key, { label });
      setRoles((current) => current.map((role) => role.key === updatedRole.key ? updatedRole : role));
      setRenameRoleForm(null);
      showToast(t('users.roleSavedToast'));
    } catch (err) {
      setRenameRoleError(err.message || t('users.roleSaveError'));
    } finally {
      setRoleSaving(false);
    }
  };
  
  const handleDeleteRole = (role) => {
    setConfirm({
      title: t('users.deleteTitle'),
      message: t('users.roleDeleteConfirm', { name: role.label }),
      confirmLabel: t('users.delete'),
      onConfirm: async () => {
        try {
          setRoleError('');
          await deleteRole(role.key);
          setRoles(await fetchRoles());
          if (roleFilter === role.key) setRoleFilter('all');
          resetRoleForm();
          showToast(t('users.roleDeletedToast', { name: role.label }));
        } catch (err) {
          const message = err.message || t('users.roleDeleteError');
          setRoleError(message);
          showToast(message, 'error');
        }
      },
    });
  };
  
  const openEditModal = (user) => {
    setError('');
    setEditingUser(user);
    const attrs = getUserAttributions(user);
    setForm({
      name: user.name || '',
      email: user.email || '',
      password: '',
      role: user.role || 'member',
      content_attributions: attrs.length
        ? attrs.map((attr) => ({
            team_id: attr?.team?.id ? String(attr.team.id) : (attr?.team_id ? String(attr.team_id) : ''),
            hashtags: Array.isArray(attr?.hashtags) ? attr.hashtags.join(', ') : '',
          }))
        : [{ team_id: '', hashtags: '' }],
    });
    setIsEditorOpen(true);
  };

  const handleAttributionRowChange = (index, field, value) => {
    setForm((current) => ({
      ...current,
      content_attributions: (current.content_attributions || []).map((row, idx) => (
        idx === index ? { ...row, [field]: value } : row
      )),
    }));
  };

  const addAttributionRow = () => {
    setForm((current) => ({
      ...current,
      content_attributions: [...(current.content_attributions || []), { team_id: '', hashtags: '' }],
    }));
  };

  const removeAttributionRow = (index) => {
    setForm((current) => {
      const next = (current.content_attributions || []).filter((_, idx) => idx !== index);
      return {
        ...current,
        content_attributions: next.length ? next : [{ team_id: '', hashtags: '' }],
      };
    });
  };
  
  const closeEditor = () => {
    setIsEditorOpen(false);
    setEditingUser(null);
    setForm(createInitialForm());
    setError('');
  };
  
  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({
      ...current,
      [name]: value,
    }));
  };
  
  const handleAttributionChange = async (user, field, value) => {
    const statusKey = `${user.id}:${field}`;
    const existingTimer = attributionStatusTimers.current.get(statusKey);
    if (existingTimer) window.clearTimeout(existingTimer);
    setAttributionStatus((current) => ({ ...current, [statusKey]: 'saving' }));
    const payload = field === 'content_team_id'
      ? { content_team_id: value || null }
      : { content_hashtags: value };
    try {
      setError('');
      await updateUser(user.id, payload);
      await loadData();
      setAttributionStatus((current) => ({ ...current, [statusKey]: 'saved' }));
      const timer = window.setTimeout(() => {
        setAttributionStatus((current) => {
          const next = { ...current };
          delete next[statusKey];
          return next;
        });
        attributionStatusTimers.current.delete(statusKey);
      }, 1800);
      attributionStatusTimers.current.set(statusKey, timer);
      showToast(t('users.updatedToast'));
      return true;
    } catch (err) {
      const message = err.message || t('users.updateError');
      setAttributionStatus((current) => ({ ...current, [statusKey]: 'error' }));
      setError(message);
      showToast(message, 'error');
      return false;
    }
  };
  
  const handleSubmit = async (event) => {
    event.preventDefault();
  
    try {
      setSaving(true);
      setError('');
  
      const payload = {
        name: form.name.trim(),
        email: form.email.trim(),
        role: form.role,
        content_attributions: (form.content_attributions || []).map((row) => ({
          team_id: row.team_id || null,
          hashtags: String(row.hashtags || '').trim(),
        })),
      };
  
      if (form.password.trim()) {
        payload.password = form.password;
      }
  
      if (editingUser) {
        await updateUser(editingUser.id, payload);
      } else {
        await createUser({
          ...payload,
          password: form.password,
        });
      }
  
      closeEditor();
      await loadData();
      showToast(editingUser ? t('users.updatedToast') : t('users.createdToast'));
    } catch (err) {
      setError(err.message || t(editingUser ? 'users.updateError' : 'users.createError'));
    } finally {
      setSaving(false);
    }
  };
  
  const handleDelete = (user) => {
    setConfirm({
      title: t('users.deleteTitle'),
      message: t('users.deleteConfirm', { name: user.name, email: user.email }),
      confirmLabel: t('users.delete'),
      bookingAction: 'keep',
      onConfirm: async (bookingAction) => {
        try {
          setDeletingId(user.id);
          setError('');
          await deleteUser(user.id, { bookingAction });
          await loadData();
          showToast(t('users.deleteDone', { name: user.name }));
        } catch (err) {
          const message = err.message || t('users.deleteError');
          setError(message);
          showToast(message, 'error');
        } finally {
          setDeletingId(null);
        }
      },
    });
  };
  
  const handleToggleActive = async (user) => {
    const nextActive = user.is_active === false;
    try {
      setTogglingId(user.id);
      setError('');
      const updatedUser = await updateUser(user.id, { is_active: nextActive });
      setUsers((current) => current.map((item) => (item.id === user.id ? updatedUser : item)));
      setSelectedIds((current) => {
        if (!current.has(user.id)) return current;
        const next = new Set(current);
        next.delete(user.id);
        return next;
      });
      showToast(nextActive ? t('users.enabledToast', { name: user.name }) : t('users.disabledToast', { name: user.name }));
    } catch (err) {
      const message = err.message || 'Không cập nhật được trạng thái.';
      setError(message);
      showToast(message, 'error');
    } finally {
      setTogglingId(null);
    }
  };
  
  const openBookingsDrawer = async (user) => {
    setBookingDrawerUser(user);
    setUserBookings([]);
    setUserBookingsLoading(true);
    setUserBookingsError('');
    setTargetReassignStaffId('');
    try {
      const response = await fetchUserBookings(user.id);
      setUserBookings(response.bookings || []);
    } catch (err) {
      setUserBookingsError(err.message || t('users.loadError'));
    } finally {
      setUserBookingsLoading(false);
    }
  };
  
  const closeBookingsDrawer = () => {
    if (userBookingsBusy) return;
    setBookingDrawerUser(null);
    setUserBookings([]);
    setUserBookingsError('');
  };
  
  const handleUnassignSingleBooking = async (booking) => {
    if (!bookingDrawerUser) return;
    if (!window.confirm(t('users.unassignSingleConfirm'))) return;
    try {
      setUserBookingsBusy(true);
      await unassignUserBookings(bookingDrawerUser.id, { bookingIds: [booking.id] });
      setUserBookings((current) => current.filter((item) => item.id !== booking.id));
      showToast(t('users.unassignSuccess'));
    } catch (err) {
      setUserBookingsError(err.message || t('users.updateError'));
      showToast(err.message || t('users.updateError'), 'error');
    } finally {
      setUserBookingsBusy(false);
    }
  };
  
  const handleUnassignAllBookings = async () => {
    if (!bookingDrawerUser || !userBookings.length) return;
    if (!window.confirm(t('users.unassignAllConfirm', { count: userBookings.length }))) return;
    try {
      setUserBookingsBusy(true);
      await unassignUserBookings(bookingDrawerUser.id);
      setUserBookings([]);
      showToast(t('users.unassignAllSuccess'));
    } catch (err) {
      setUserBookingsError(err.message || t('users.updateError'));
      showToast(err.message || t('users.updateError'), 'error');
    } finally {
      setUserBookingsBusy(false);
    }
  };
  
  const handleReassignAllBookings = async () => {
    if (!bookingDrawerUser || !userBookings.length || !targetReassignStaffId) return;
    const targetUser = users.find((u) => String(u.id) === String(targetReassignStaffId));
    if (!window.confirm(t('users.reassignConfirm', { count: userBookings.length }))) return;
    try {
      setUserBookingsBusy(true);
      await unassignUserBookings(bookingDrawerUser.id, { targetStaffId: Number(targetReassignStaffId) });
      setUserBookings([]);
      showToast(
        targetUser
          ? `${t('users.reassignAllSuccess')} (${targetUser.name})`
          : t('users.reassignAllSuccess'),
      );
    } catch (err) {
      setUserBookingsError(err.message || t('users.updateError'));
      showToast(err.message || t('users.updateError'), 'error');
    } finally {
      setUserBookingsBusy(false);
    }
  };
  
  const handleBackdropClick = (event) => {
    if (event.target !== event.currentTarget) return;
    closeEditor();
  };
  

  return {
    activeFilters,
    activeUsers,
    allPageSelected,
    attributionStatus,
    bookingDrawerUser,
    bulkAssignTeam,
    bulkBusy,
    bulkChangeRole,
    closeBookingsDrawer,
    closeEditor,
    closeRoleCreate,
    closeRoleRename,
    closeTeamEditor,
    confirm,
    confirmBulkDelete,
    confirmPending,
    createRoleError,
    createRoleForm,
    currentPage,
    deletingId,
    disabledUsers,
    editRole,
    editTeam,
    editingRoleKey,
    editingTeamId,
    editingUser,
    error,
    filteredRows,
    form,
    getRoleLabel,
    addAttributionRow,
    handleAttributionChange,
    handleAttributionRowChange,
    handleBackdropClick,
    handleChange,
    handleDelete,
    handleDeleteRole,
    handleDeleteTeam,
    handleReassignAllBookings,
    handleRoleSubmit,
    handleRoleRename,
    handleSubmit,
    handleTeamSubmit,
    handleToggleActive,
    handleUnassignAllBookings,
    handleUnassignSingleBooking,
    isAdmin,
    isEditorOpen,
    isRoleCreateOpen,
    isTeamEditorOpen,
    loading,
    openBookingsDrawer,
    openCreateModal,
    openEditModal,
    openRoleCreate,
    openRoleRename,
    openTeamCreate,
    pageRows,
    pageSize,
    queryInput,
    removeAttributionRow,
    renameRoleError,
    renameRoleForm,
    roleError,
    roleFilter,
    roleForm,
    roleHasChanges,
    roleOptions,
    roleSaving,
    roles,
    runConfirm,
    saving,
    selectAllRef,
    selectedIds,
    setConfirm,
    setCreateRoleForm,
    setCurrentPage,
    setPageSize,
    setQueryInput,
    setRenameRoleForm,
    setRoleFilter,
    setRoleForm,
    setSelectedIds,
    setStatusFilter,
    setTargetReassignStaffId,
    setTeamFilter,
    setTeamForm,
    statusFilter,
    sortConfig,
    t,
    targetReassignStaffId,
    teamError,
    teamFilter,
    teamForm,
    teamSaveStatus,
    teamSaving,
    teams,
    toast,
    toggleRolePermission,
    toggleSort,
    toggleSelect,
    toggleSelectAll,
    togglingId,
    totalPages,
    userBookings,
    userBookingsBusy,
    userBookingsError,
    userBookingsLoading,
    users,
  };
};
