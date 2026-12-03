import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'react-router-dom';
import {
  Check,
  CheckCheck,
  ChevronDown,
  ChevronsUpDown,
  ChevronUp,
  Ellipsis,
  LoaderCircle,
  Lock,
  Pencil,
  Plus,
  Search,
  Trash2,
  UsersRound,
  X,
} from 'lucide-react';
import AppAvatar from '../AppAvatar';
import Pagination from '../Pagination';
import { hasPermission } from '../../lib/session';
import { useSession } from '../../lib/useSession';
import { EmployeeOverlays } from './components/EmployeeOverlays';
import { RoleEditor, RoleForm, RoleRenameEditor } from './components/RoleEditor';
import { useEmployeeManagement } from './hooks/useEmployeeManagement';
import '../../styles/pages/admin.css';

const normalizeHashtags = (values) => [...new Map(
  values
    .flatMap((value) => String(value || '').split(','))
    .map((value) => value.trim().replace(/^#+/, ''))
    .filter(Boolean)
    .map((value) => [value.toLocaleLowerCase(), value]),
).values()];

const getRoleTone = (role = '') => {
  const normalizedRole = String(role).toLowerCase();
  if (normalizedRole === 'admin' || normalizedRole === 'administrator') return 'admin';
  if (['manager', 'editor', 'leader'].includes(normalizedRole)) return 'manager';
  return 'member';
};

const InlineSaveStatus = ({ status }) => {
  if (!status) return null;
  return (
    <span className={`employee-table__save-status is-${status}`} role="status">
      {status === 'saving' ? <LoaderCircle size={13} aria-hidden="true" /> : null}
      {status === 'saved' ? <Check size={13} aria-hidden="true" /> : null}
      {status === 'saving' ? 'Đang lưu' : status === 'saved' ? 'Đã lưu' : 'Lỗi lưu'}
    </span>
  );
};

const SortableHeader = ({ active, direction, label, onClick }) => (
  <th aria-sort={active ? (direction === 'asc' ? 'ascending' : 'descending') : 'none'}>
    <button className="employee-table__sort-button" type="button" onClick={onClick}>
      <span>{label}</span>
      {active && direction === 'asc' ? <ChevronUp size={14} aria-hidden="true" /> : null}
      {active && direction === 'desc' ? <ChevronDown size={14} aria-hidden="true" /> : null}
      {!active ? <ChevronsUpDown size={14} aria-hidden="true" /> : null}
    </button>
  </th>
);

const HashtagEditor = ({ suggestions, user, onSave, status, disabled = false, t }) => {
  const sourceTags = useMemo(
    () => normalizeHashtags(user.content_attribution?.hashtags || []),
    [user.content_attribution?.hashtags],
  );
  const [tags, setTags] = useState(sourceTags);
  const [draft, setDraft] = useState('');
  const listId = `employee-hashtag-suggestions-${user.id}`;

  useEffect(() => {
    setTags(sourceTags);
  }, [sourceTags]);

  const persist = (nextTags) => {
    if (disabled) return;
    const normalized = normalizeHashtags(nextTags);
    setTags(normalized);
    if (normalized.join(',') !== sourceTags.join(',')) {
      onSave(user, 'content_hashtags', normalized.join(', '));
    }
  };

  const addDraft = () => {
    if (disabled || !draft.trim()) return;
    persist([...tags, draft]);
    setDraft('');
  };

  return (
    <div className="employee-table__hashtag-editor">
      <div className="employee-table__tag-input-wrap">
        {tags.map((tag) => (
          <span className="employee-table__editable-tag" key={tag.toLocaleLowerCase()}>
            #{tag}
            {!disabled ? (
              <button
                type="button"
                aria-label={`Xóa hashtag ${tag}`}
                disabled={status === 'saving'}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => persist(tags.filter((item) => item !== tag))}
              >
                <X size={11} aria-hidden="true" />
              </button>
            ) : null}
          </span>
        ))}
        {!disabled ? (
          <>
            <input
              value={draft}
              list={listId}
              disabled={status === 'saving'}
              aria-label={`${t('users.hashtags')}: ${user.name}`}
              placeholder={tags.length ? 'Thêm…' : t('users.hashtagsPlaceholder')}
              onChange={(event) => setDraft(event.target.value)}
              onBlur={addDraft}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ',') {
                  event.preventDefault();
                  addDraft();
                }
              }}
            />
            <datalist id={listId}>
              {suggestions.filter((tag) => !tags.includes(tag)).map((tag) => (
                <option value={tag} key={tag} />
              ))}
            </datalist>
          </>
        ) : tags.length === 0 ? (
          <span className="row-subtitle">—</span>
        ) : null}
      </div>
      <InlineSaveStatus status={status} />
    </div>
  );
};

const EmployeeTable = ({ heroSubtitle }) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    activeFilters,
    addAttributionRow,
    allPageSelected,
    attributionStatus,
    bulkAssignTeam,
    bulkBusy,
    bulkChangeRole,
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
    editRole,
    editTeam,
    editingRoleKey,
    editingTeamId,
    editingUser,
    error,
    filteredRows,
    form,
    getRoleLabel,
    handleAttributionChange,
    handleAttributionRowChange,
    handleBackdropClick,
    handleChange,
    handleDelete,
    handleDeleteRole,
    handleDeleteTeam,
    handleRoleSubmit,
    handleRoleRename,
    handleSubmit,
    handleTeamSubmit,
    handleToggleActive,
    isAdmin,
    isEditorOpen,
    isRoleCreateOpen,
    isTeamEditorOpen,
    loading,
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
    setTeamFilter,
    setTeamForm,
    statusFilter,
    sortConfig,
    t,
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
    users,
  } = useEmployeeManagement();
  const session = useSession();
  const canManageUsers = hasPermission(session, 'admin.users.manage');
  const managementTabs = [
    { key: 'users', label: 'Người dùng', count: users.length, permission: ['admin.users.view', 'admin.users.manage'] },
    { key: 'teams', label: 'Team', count: teams.length, permission: 'admin.teams.manage' },
    { key: 'roles', label: 'Vai trò', count: roles.length, permission: 'admin.roles.manage' },
  ].filter((tab) => hasPermission(session, tab.permission));
  const requestedTab = searchParams.get('tab');
  const activeTab = managementTabs.find((tab) => tab.key === requestedTab)?.key ?? managementTabs[0]?.key;
  const [teamQuery, setTeamQuery] = useState('');
  const [teamSort, setTeamSort] = useState('name-asc');
  const [teamScope, setTeamScope] = useState('all');
  const hashtagSuggestions = useMemo(() => normalizeHashtags(
    users.flatMap((user) => user.content_attribution?.hashtags || []),
  ).sort((left, right) => left.localeCompare(right, 'vi')), [users]);
  const visibleTeams = useMemo(() => {
    const query = teamQuery.trim().toLocaleLowerCase('vi');
    const foldedQuery = query.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    return teams
      .filter((team) => {
        const count = Number(team.user_count) || 0;
        if (teamScope === 'empty' && count !== 0) return false;
        if (teamScope === 'active' && count === 0) return false;
        if (!query) return true;
        const name = String(team.name || '').toLocaleLowerCase('vi');
        return name.includes(query) || name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(foldedQuery);
      })
      .sort((left, right) => {
        if (teamSort.startsWith('count')) {
          const comparison = (Number(left.user_count) || 0) - (Number(right.user_count) || 0);
          return teamSort === 'count-asc' ? comparison : -comparison;
        }
        const comparison = String(left.name || '').localeCompare(String(right.name || ''), 'vi', { sensitivity: 'base' });
        return teamSort === 'name-desc' ? -comparison : comparison;
      });
  }, [teamQuery, teamScope, teamSort, teams]);
  const teamMemberCount = useMemo(
    () => teams.reduce((total, team) => total + (Number(team.user_count) || 0), 0),
    [teams],
  );
  return (
    <div className="page employee-table-page">
      {heroSubtitle ? (
        <section className="page__hero admin-page__hero employee-table__hero">
          <div className="employee-table__hero-copy">
            <p className="page__subtitle">{heroSubtitle}</p>
          </div>
        </section>
      ) : null}

      <nav className="employee-table__tabs" aria-label="Quản lý hệ thống">
        {managementTabs.map((tab) => (
          <button
            className={`employee-table__tab${activeTab === tab.key ? ' is-active' : ''}`}
            type="button"
            key={tab.key}
            onClick={() => {
              if (requestedTab !== tab.key) {
                setSearchParams((current) => {
                  const next = new URLSearchParams(current);
                  next.set('tab', tab.key);
                  return next;
                }, { replace: true, preventScrollReset: true });
              }
              setSelectedIds(new Set());
              setCurrentPage(1);
            }}
            aria-current={activeTab === tab.key ? 'page' : undefined}
          >
            <span>{tab.label}</span>
            <strong>{tab.count}</strong>
          </button>
        ))}
      </nav>

      {activeTab === 'users' ? (
        <>
          {error && !isEditorOpen ? (
            <section className="section-card empty-state empty-state--compact">
              <div>{error}</div>
            </section>
          ) : null}

          <section className="section-card employee-table__table-card">
            <div className="employee-table__toolbar">
              <div className="employee-table__search">
                <Search className="employee-table__search-icon" size={16} aria-hidden="true" />
                <label className="sr-only" htmlFor="user-search">{t('users.search')}</label>
                <input
                  id="user-search"
                  value={queryInput}
                  onChange={(event) => setQueryInput(event.target.value)}
                  placeholder={t('users.searchPlaceholder')}
                />
                {queryInput ? (
                  <button
                    type="button"
                    className="employee-table__search-clear"
                    onClick={() => setQueryInput('')}
                    aria-label={t('users.clearSearch')}
                  >
                    <X size={14} aria-hidden="true" />
                  </button>
                ) : null}
              </div>

              <div className="employee-table__status-filter employee-table__select-wrap">
                <label className="sr-only" htmlFor="user-status-filter">{t('users.filterStatus')}</label>
                <select
                  id="user-status-filter"
                  value={statusFilter}
                  onChange={(event) => setStatusFilter(event.target.value)}
                >
                  <option value="all">{t('users.allStatuses')}</option>
                  <option value="active">{t('users.statusActive')}</option>
                  <option value="disabled">{t('users.statusDisabled')}</option>
                </select>
              </div>

              <div className="employee-table__role-filter employee-table__select-wrap">
                <label className="sr-only" htmlFor="user-role-filter">{t('users.filterRole')}</label>
                <select
                  id="user-role-filter"
                  value={roleFilter}
                  onChange={(event) => setRoleFilter(event.target.value)}
                >
                  <option value="all">{t('users.allRoles')}</option>
                  {roleOptions.map((role) => (
                    <option key={role} value={role}>{getRoleLabel(role)}</option>
                  ))}
                </select>
              </div>

              <div className="employee-table__team-filter employee-table__select-wrap">
                <label className="sr-only" htmlFor="user-team-filter">{t('users.filterTeam')}</label>
                <select
                  id="user-team-filter"
                  value={teamFilter}
                  onChange={(event) => setTeamFilter(event.target.value)}
                >
                  <option value="all">{t('users.allTeams')}</option>
                  <option value="unassigned">{t('users.unassignedTeam')}</option>
                  {teams.map((team) => (
                    <option key={team.id} value={String(team.id)}>{team.name}</option>
                  ))}
                </select>
              </div>

              {activeFilters ? (
                <button
                  className="button button--ghost button--small employee-table__clear-filters"
                  type="button"
                  onClick={() => {
                    setQueryInput('');
                    setStatusFilter('all');
                    setRoleFilter('all');
                    setTeamFilter('all');
                  }}
                  disabled={!activeFilters}
                >
                  {t('users.clearFilter')}
                </button>
              ) : null}

              {canManageUsers ? (
                <button
                  className="button employee-table__create-btn"
                  type="button"
                  onClick={openCreateModal}
                >
                  <Plus size={16} aria-hidden="true" />
                  <span>{t('users.create')}</span>
                </button>
              ) : null}
            </div>

          {canManageUsers && selectedIds.size > 0 ? (
            <div className="employee-table__bulk-bar">
              <span className="employee-table__bulk-count">
                <span className="employee-table__bulk-count-badge" aria-hidden="true"><CheckCheck size={14} /></span>
                {t('users.bulkSelected', { count: selectedIds.size })}
              </span>
              <div className="employee-table__bulk-tools">
                <label className="employee-table__bulk-action">
                  <span className="sr-only">{t('users.bulkRolePlaceholder')}</span>
                  <select value="" onChange={(event) => bulkChangeRole(event.target.value)} disabled={bulkBusy}>
                    <option value="" disabled>{t('users.bulkRolePlaceholder')}</option>
                    {roleOptions.map((role) => (
                      <option key={role} value={role}>{getRoleLabel(role)}</option>
                    ))}
                  </select>
                </label>
                <label className="employee-table__bulk-action">
                  <span className="sr-only">{t('users.bulkTeamPlaceholder')}</span>
                  <select value="" onChange={(event) => bulkAssignTeam(event.target.value)} disabled={bulkBusy}>
                    <option value="" disabled>{t('users.bulkTeamPlaceholder')}</option>
                    <option value="unassigned">{t('users.bulkUnassigned')}</option>
                    {teams.map((team) => (
                      <option key={team.id} value={String(team.id)}>{team.name}</option>
                    ))}
                  </select>
                </label>
                {isAdmin ? (
                  <button className="button button--small button--danger employee-table__bulk-delete" type="button" onClick={confirmBulkDelete} disabled={bulkBusy}>
                    <Trash2 size={14} aria-hidden="true" />
                    {t('users.delete')}
                  </button>
                ) : null}
                <button className="button button--ghost button--small employee-table__bulk-clear" type="button" onClick={() => setSelectedIds(new Set())} disabled={bulkBusy}>
                  <X size={14} aria-hidden="true" />
                  {t('users.bulkClear')}
                </button>
              </div>
            </div>
          ) : null}

          <div className="table-wrap">
          <table className="data-table employee-table__data-table">
            <thead>
              <tr>
                {canManageUsers ? (
                  <th className="employee-table__select-cell">
                    <input
                      ref={selectAllRef}
                      type="checkbox"
                      aria-label={t('users.selectAll')}
                      checked={allPageSelected}
                      onChange={toggleSelectAll}
                    />
                  </th>
                ) : null}
                <SortableHeader active={sortConfig.key === 'name'} direction={sortConfig.direction} label={t('users.account')} onClick={() => toggleSort('name')} />
                <SortableHeader active={sortConfig.key === 'role'} direction={sortConfig.direction} label={t('users.role')} onClick={() => toggleSort('role')} />
                <SortableHeader active={sortConfig.key === 'status'} direction={sortConfig.direction} label={t('users.status')} onClick={() => toggleSort('status')} />
                <SortableHeader active={sortConfig.key === 'team'} direction={sortConfig.direction} label="Team" onClick={() => toggleSort('team')} />
                <th>{t('users.hashtags')}</th>
                {canManageUsers ? <th className="cell-actions employee-table__sticky-actions">{t('users.actions')}</th> : null}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr className="table-state-row">
                  <td className="table-state-cell" colSpan={canManageUsers ? 7 : 5}>
                    <div className="empty-state table-empty-state">
                      <div className="loading-dot" />
                      <div>{t('users.loading')}</div>
                    </div>
                  </td>
                </tr>
              ) : pageRows.length ? (
                pageRows.map((user) => (
                  <tr
                    key={user.id}
                    className={`${user.is_active === false ? 'is-disabled' : ''}${selectedIds.has(user.id) ? ' is-selected' : ''}`.trim() || undefined}
                    onDoubleClick={(event) => {
                      if (canManageUsers && !event.target.closest('button, input, select, label')) openEditModal(user);
                    }}
                  >
                    {canManageUsers ? (
                      <td className="employee-table__select-cell">
                        <input
                          type="checkbox"
                          aria-label={t('users.selectUser', { name: user.name })}
                          checked={selectedIds.has(user.id)}
                          onChange={() => toggleSelect(user.id)}
                        />
                      </td>
                    ) : null}
                    <td>
                      <div className="employee-table__account-cell">
                        <AppAvatar src={user.avatar_url} name={user.name} seed={user.id} className="employee-table__avatar" />
                        <div className="employee-table__account">
                          {canManageUsers ? (
                            <button className="employee-table__account-button row-title" type="button" onClick={() => openEditModal(user)}>
                              {user.name}
                            </button>
                          ) : (
                            <span className="row-title">
                              {user.name}
                            </span>
                          )}
                          <span className="row-subtitle">{user.email}</span>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span className={`chip employee-table__role-chip employee-table__role-chip--${getRoleTone(user.role)}`}>
                        {getRoleLabel(user.role)}
                      </span>
                    </td>
                    <td>
                      <label
                        className={`employee-table__switch ${user.is_active === false ? 'is-disabled' : 'is-active'}`}
                        title={!canManageUsers ? t('users.status') : (user.is_active === false ? t('users.enable') : t('users.disable'))}
                      >
                        <input
                          type="checkbox"
                          checked={user.is_active !== false}
                          disabled={!canManageUsers || togglingId === user.id}
                          onChange={() => handleToggleActive(user)}
                          aria-label={`${t('users.status')}: ${user.name}`}
                        />
                        <span className="employee-table__switch-track" aria-hidden="true">
                          <span className="employee-table__switch-thumb" />
                        </span>
                        {togglingId === user.id ? (
                          <span className="employee-table__switch-label">{t('users.saving')}</span>
                        ) : user.is_active === false ? (
                          <span className="employee-table__status-pill is-disabled">{t('users.statusDisabled')}</span>
                        ) : null}
                      </label>
                    </td>
                    <td className="employee-table__attribution-cell">
                      {Array.isArray(user.content_attributions) && user.content_attributions.length > 1 ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                          {user.content_attributions.map((attr, idx) => (
                            <span key={attr.id || idx} className="employee-table__status-pill" style={{ width: 'fit-content' }}>
                              {attr.team?.name || teams.find((tItem) => String(tItem.id) === String(attr.team_id || ''))?.name || t('users.unassignedTeam')}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <div className="employee-table__inline-field">
                          <select
                            className="employee-table__inline-select"
                            value={user.content_attribution?.team?.id ? String(user.content_attribution.team.id) : ''}
                            disabled={!canManageUsers || attributionStatus[`${user.id}:content_team_id`] === 'saving'}
                            aria-label={`${t('users.team')}: ${user.name}`}
                            onChange={(event) => handleAttributionChange(user, 'content_team_id', event.target.value)}
                          >
                            <option value="">{t('users.unassignedTeam')}</option>
                            {teams.map((team) => <option key={team.id} value={String(team.id)}>{team.name}</option>)}
                          </select>
                          <InlineSaveStatus status={attributionStatus[`${user.id}:content_team_id`]} />
                        </div>
                      )}
                    </td>
                    <td>
                      {Array.isArray(user.content_attributions) && user.content_attributions.length > 1 ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                          {user.content_attributions.map((attr, idx) => (
                            <div key={attr.id || idx} style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                              <strong>{attr.team?.name || t('users.unassignedTeam')}:</strong>{' '}
                              {(attr.hashtags || []).join(', ') || '—'}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <HashtagEditor
                          suggestions={hashtagSuggestions}
                          user={user}
                          onSave={handleAttributionChange}
                          status={attributionStatus[`${user.id}:content_hashtags`]}
                          disabled={!canManageUsers}
                          t={t}
                        />
                      )}
                    </td>
                    {canManageUsers ? (
                      <td className="cell-actions employee-table__sticky-actions">
                        <div className="employee-table__row-actions">
                          <button
                            type="button"
                            className="employee-table__action-button"
                            aria-label={`${t('users.edit')}: ${user.name}`}
                            title={t('users.edit')}
                            onClick={() => openEditModal(user)}
                          >
                            <Pencil size={15} aria-hidden="true" />
                          </button>
                          {isAdmin ? (
                            <button
                              type="button"
                              className="employee-table__action-button employee-table__action-button--danger"
                              aria-label={`${t('users.delete')}: ${user.name}`}
                              title={t('users.delete')}
                              onClick={() => handleDelete(user)}
                              disabled={deletingId === user.id}
                            >
                              {deletingId === user.id
                                ? <LoaderCircle size={15} aria-hidden="true" />
                                : <Trash2 size={15} aria-hidden="true" />}
                            </button>
                          ) : null}
                        </div>
                      </td>
                    ) : null}
                  </tr>
                ))
              ) : (
                <tr className="table-state-row">
                  <td className="table-state-cell" colSpan={canManageUsers ? 7 : 5}>
                    <div className="empty-state empty-state--compact table-empty-state">
                      <div>{t('users.noMatch')}</div>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="employee-table__pagination">
          <div className="employee-table__pagination-summary">
            <span className="employee-table__pagination-meta">
              {t('users.showing', { visible: pageRows.length, total: filteredRows.length })}
            </span>
            <label className="employee-table__page-size">
              <span>Số dòng</span>
              <select value={pageSize} onChange={(event) => setPageSize(Number(event.target.value))}>
                {[10, 25, 50].map((size) => <option value={size} key={size}>{size}</option>)}
              </select>
            </label>
          </div>
          <Pagination
            currentPage={currentPage}
            totalPages={totalPages}
            onPageChange={setCurrentPage}
            previousLabel={t('common.previous')}
            nextLabel={t('common.next')}
            ariaLabel={t('users.pageOf', { page: currentPage, total: totalPages })}
          />
        </div>
          </section>
        </>
      ) : null}

      {activeTab === 'teams' ? (
        <>
        <section className="section-card employee-table__management-card employee-table__team-manager" aria-labelledby="team-manager-title">
          <div className="section-card__header employee-table__team-header">
            <div>
              <h2 id="team-manager-title" className="section-card__title">Quản lý team</h2>
              <p className="section-card__meta">{teams.length} team · {teamMemberCount} nhân viên đã phân nhóm</p>
            </div>
            <button className="button button--small" type="button" onClick={openTeamCreate}>
              <Plus size={15} aria-hidden="true" />
              Thêm team
            </button>
          </div>

          <section className="employee-table__role-list-panel employee-table__team-list-panel">
              <div className="employee-table__team-toolbar">
                <div className="employee-table__team-search">
                  <Search size={15} aria-hidden="true" />
                  <label className="sr-only" htmlFor="team-search">Tìm team</label>
                  <input
                    id="team-search"
                    value={teamQuery}
                    onChange={(event) => setTeamQuery(event.target.value)}
                    placeholder="Tìm theo tên team…"
                  />
                  {teamQuery ? (
                    <button type="button" onClick={() => setTeamQuery('')} aria-label="Xóa tìm kiếm team">
                      <X size={13} aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
                <label className="employee-table__team-filter-control">
                  <span className="sr-only">Lọc team</span>
                  <select value={teamScope} onChange={(event) => setTeamScope(event.target.value)}>
                    <option value="all">Tất cả team</option>
                    <option value="active">Có nhân viên</option>
                    <option value="empty">Team trống</option>
                  </select>
                </label>
                <label className="employee-table__team-filter-control">
                  <span className="sr-only">Sắp xếp team</span>
                  <select value={teamSort} onChange={(event) => setTeamSort(event.target.value)}>
                    <option value="name-asc">Tên A–Z</option>
                    <option value="name-desc">Tên Z–A</option>
                    <option value="count-desc">Nhiều nhân viên nhất</option>
                    <option value="count-asc">Ít nhân viên nhất</option>
                  </select>
                </label>
              </div>
              <div className="employee-table__team-list" aria-live="polite">
                {visibleTeams.length ? visibleTeams.map((team) => (
                  <article className={`employee-table__team-card${editingTeamId === team.id ? ' is-active' : ''}`} key={team.id}>
                    {editingTeamId === team.id ? (
                      <form className="employee-table__team-inline-form" onSubmit={handleTeamSubmit}>
                        <input
                          value={teamForm.name}
                          required
                          autoFocus
                          maxLength={120}
                          onChange={(event) => setTeamForm({ name: event.target.value })}
                          onKeyDown={(event) => {
                            if (event.key === 'Escape') closeTeamEditor();
                          }}
                          aria-label={`Tên team ${team.name}`}
                        />
                        <div className="employee-table__team-inline-actions">
                          <button type="button" onClick={closeTeamEditor} disabled={teamSaving} aria-label="Hủy sửa" title="Hủy">
                            <X size={15} aria-hidden="true" />
                          </button>
                          <button className="is-save" type="submit" disabled={teamSaving} aria-label="Lưu thay đổi" title="Lưu">
                            {teamSaving ? <LoaderCircle size={15} aria-hidden="true" /> : <Check size={15} aria-hidden="true" />}
                          </button>
                        </div>
                        <InlineSaveStatus status={teamSaveStatus === 'idle' ? null : teamSaveStatus} />
                      </form>
                    ) : (
                      <>
                        <button type="button" className="employee-table__team-card-main" onClick={() => editTeam(team)}>
                          <span className="employee-table__team-avatar" aria-hidden="true">
                            {String(team.name || 'T').trim().slice(0, 2).toLocaleUpperCase('vi')}
                          </span>
                          <span className="employee-table__team-card-copy">
                            <strong>{team.name}</strong>
                            <span><UsersRound size={13} aria-hidden="true" /> {team.user_count || 0} nhân viên</span>
                          </span>
                        </button>
                        <div className="employee-table__team-card-actions">
                          <button type="button" onClick={() => editTeam(team)} aria-label={`Sửa team ${team.name}`} title="Sửa team">
                            <Pencil size={15} aria-hidden="true" />
                          </button>
                          {isAdmin ? (
                            <button className="is-danger" type="button" onClick={() => handleDeleteTeam(team)} aria-label={`Xóa team ${team.name}`} title="Xóa team">
                              <Trash2 size={15} aria-hidden="true" />
                            </button>
                          ) : null}
                        </div>
                      </>
                    )}
                  </article>
                )) : (
                  <div className="employee-table__team-empty">
                    <span className="employee-table__team-empty-icon"><UsersRound size={22} aria-hidden="true" /></span>
                    <strong>{teams.length ? 'Không tìm thấy team phù hợp' : 'Chưa có team nào'}</strong>
                    <p>{teams.length ? 'Thử thay đổi từ khóa hoặc bộ lọc.' : 'Tạo team để nhóm nhân viên và theo dõi báo cáo dễ hơn.'}</p>
                    {teams.length ? (
                      <button className="button button--ghost button--small" type="button" onClick={() => { setTeamQuery(''); setTeamScope('all'); }}>Xóa bộ lọc</button>
                    ) : (
                      <button className="button button--small" type="button" onClick={openTeamCreate}><Plus size={14} aria-hidden="true" /> Tạo team đầu tiên</button>
                    )}
                  </div>
                )}
              </div>
          </section>
        </section>
        {isTeamEditorOpen ? createPortal(
          <div
            className="modal-backdrop"
            role="presentation"
            onClick={(event) => {
              if (event.target === event.currentTarget && !teamSaving) closeTeamEditor();
            }}
          >
            <form
              className="modal-card employee-table__team-editor-modal"
              role="dialog"
              aria-modal="true"
              aria-label={editingTeamId ? 'Chỉnh sửa team' : 'Tạo team mới'}
              onSubmit={handleTeamSubmit}
            >
              <div className="employee-table__team-editor-close-row">
                <button className="employee-table__modal-close" type="button" onClick={closeTeamEditor} disabled={teamSaving} aria-label="Đóng">
                  <X size={18} aria-hidden="true" />
                </button>
              </div>
              <div className="employee-table__team-editor-body">
                {teamError ? <div className="employee-table__inline-error empty-state empty-state--compact" role="alert">{teamError}</div> : null}
                <div className="field">
                  <label htmlFor="content-team-name">Tên team</label>
                  <input
                    id="content-team-name"
                    value={teamForm.name}
                    required
                    autoFocus
                    maxLength={120}
                    onChange={(event) => setTeamForm({ name: event.target.value })}
                    placeholder="Ví dụ: Content MKT"
                  />
                </div>
                <div className="employee-table__team-save-feedback">
                  <InlineSaveStatus status={teamSaveStatus === 'idle' ? null : teamSaveStatus} />
                </div>
              </div>
              <div className="actions employee-table__team-editor-actions">
                <button className="button button--ghost" type="button" onClick={closeTeamEditor} disabled={teamSaving}>Hủy</button>
                <button className="button" type="submit" disabled={teamSaving}>
                  {teamSaving ? <LoaderCircle size={15} aria-hidden="true" /> : null}
                  {teamSaving ? 'Đang lưu…' : editingTeamId ? 'Lưu thay đổi' : 'Tạo team'}
                </button>
              </div>
            </form>
          </div>,
          document.body,
        ) : null}
        </>
      ) : null}

      {activeTab === 'roles' ? (
        <section className="section-card employee-table__management-card" aria-labelledby="role-manager-title">
          <div className="section-card__header">
            <div>
              <h2 id="role-manager-title" className="section-card__title">{t('users.manageRoles')}</h2>
            </div>
            <button className="button button--small" type="button" onClick={openRoleCreate} disabled={roleSaving} aria-haspopup="dialog">{t('users.addRole')}</button>
          </div>

          {roleError ? <div className="employee-table__inline-error empty-state empty-state--compact" role="alert">{roleError}</div> : null}

          <div className="employee-table__management-layout">
            <section className="employee-table__role-list-panel">
              {roles.length ? (
                <div className="employee-table__role-list">
                  {roles.map((role) => {
                    const rowClass = `employee-table__role-item${editingRoleKey === role.key ? ' is-active' : ''}`;
                    if (renameRoleForm?.key === role.key) {
                      return (
                        <RoleRenameEditor
                          key={role.key}
                          className={rowClass}
                          form={renameRoleForm}
                          setForm={setRenameRoleForm}
                          error={renameRoleError}
                          saving={roleSaving}
                          onClose={closeRoleRename}
                          onSubmit={handleRoleRename}
                          t={t}
                        />
                      );
                    }

                    return (
                      <div className={rowClass} key={role.key}>
                        <button
                          type="button"
                          className="employee-table__role-edit"
                          onClick={() => editRole(role)}
                          disabled={role.is_system || roleSaving}
                          aria-pressed={editingRoleKey === role.key}
                          aria-label={role.is_system ? t('users.systemRoleNotEditable') : `Sửa vai trò ${role.label}`}
                          title={role.is_system ? t('users.systemRoleNotEditable') : undefined}
                        >
                          <strong className="employee-table__role-name">{role.label}</strong>
                          <span className="employee-table__role-user-count">{t('users.userCount', { count: role.user_count || 0 })}</span>
                        </button>
                        {role.is_system ? (
                          <span className="employee-table__role-lock" title={t('users.systemRoleLocked')} aria-label={t('users.systemRoleLocked')}>
                            <Lock size={14} aria-hidden="true" />
                          </span>
                        ) : (
                          <>
                            <button
                              className="employee-table__role-actions-trigger"
                              type="button"
                              id={`role-actions-button-${role.key}`}
                              popoverTarget={`role-actions-${role.key}`}
                              disabled={roleSaving}
                              aria-label={t('users.roleActions', { name: role.label })}
                              onClick={(event) => {
                                const anchor = event.currentTarget.getBoundingClientRect();
                                const menu = document.getElementById(`role-actions-${role.key}`);
                                const openAbove = anchor.bottom + 104 > window.innerHeight && anchor.top > 104;
                                menu.style.setProperty('--role-menu-top', openAbove ? 'auto' : `${anchor.bottom + 4}px`);
                                menu.style.setProperty('--role-menu-bottom', openAbove ? `${window.innerHeight - anchor.top + 4}px` : 'auto');
                                menu.style.setProperty('--role-menu-right', `${window.innerWidth - anchor.right}px`);
                              }}
                            >
                              <Ellipsis size={17} aria-hidden="true" />
                            </button>
                            <div className="employee-table__role-actions-menu" id={`role-actions-${role.key}`} popover="auto">
                              <button type="button" onClick={(event) => {
                                event.currentTarget.closest('[popover]').hidePopover();
                                openRoleRename(role);
                              }}>
                                <Pencil size={14} aria-hidden="true" />
                                {t('users.renameRole')}
                              </button>
                              {isAdmin && role.user_count > 0 ? (
                                <span>{t('users.roleInUse', { count: role.user_count })}</span>
                              ) : isAdmin ? (
                                <button className="employee-table__role-actions-delete" type="button" onClick={(event) => {
                                  event.currentTarget.closest('[popover]').hidePopover();
                                  handleDeleteRole(role);
                                }}>
                                  <Trash2 size={14} aria-hidden="true" />
                                  {t('users.delete')}
                                </button>
                              ) : null}
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : <div className="empty-state empty-state--compact">Chưa có vai trò nào.</div>}
            </section>

            {editingRoleKey ? (
              <RoleForm
                form={roleForm}
                setForm={setRoleForm}
                saving={roleSaving}
                hasChanges={roleHasChanges}
                onSubmit={handleRoleSubmit}
                onTogglePermission={toggleRolePermission}
                t={t}
              />
            ) : (
              <div className="employee-table__role-empty empty-state">{t('users.selectRoleToEdit')}</div>
            )}
          </div>

          {isRoleCreateOpen ? (
            <RoleEditor
              form={createRoleForm}
              setForm={setCreateRoleForm}
              error={createRoleError}
              saving={roleSaving}
              onClose={closeRoleCreate}
              onSubmit={(event) => handleRoleSubmit(event, { creating: true })}
              onTogglePermission={(key, checked) => toggleRolePermission(key, checked, { creating: true })}
              t={t}
            />
          ) : null}
        </section>
      ) : null}

      <EmployeeOverlays
        addAttributionRow={addAttributionRow}
        closeEditor={closeEditor}
        confirm={confirm}
        confirmPending={confirmPending}
        editingUser={editingUser}
        error={error}
        form={form}
        getRoleLabel={getRoleLabel}
        handleAttributionRowChange={handleAttributionRowChange}
        handleBackdropClick={handleBackdropClick}
        handleChange={handleChange}
        handleSubmit={handleSubmit}
        isEditorOpen={isEditorOpen}
        removeAttributionRow={removeAttributionRow}
        roleOptions={roleOptions}
        runConfirm={runConfirm}
        saving={saving}
        setConfirm={setConfirm}
        t={t}
        teams={teams}
        toast={toast}
      />
    </div>
  );
};

export default EmployeeTable;
