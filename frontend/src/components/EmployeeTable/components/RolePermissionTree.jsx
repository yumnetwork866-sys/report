import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
} from 'lucide-react';
import { fetchRoleLiveMarkets } from '../../../lib/api';
import { useLanguage } from '../../../lib/language';
import { LIVE_VIEW_PERMISSION, liveMarketFromPermission, liveMarketPermission, PERMISSION_GROUPS } from '../../../lib/permissions';

const DEPENDENT_VIEWS = {
  'shop.affiliate.invite': 'shop.affiliate.discovery.view',
  'shop.affiliate.message': 'shop.affiliate.discovery.view',
  'shop.bookings.manage': 'shop.bookings.video.view',
  'admin.users.manage': 'admin.users.view',
};

const DEPENDENT_ACTIONS = {
  'shop.affiliate.discovery.view': ['shop.affiliate.invite', 'shop.affiliate.message'],
  'shop.bookings.video.view': ['shop.bookings.manage'],
  'admin.users.view': ['admin.users.manage'],
};

const TreeCheckbox = ({ checked, indeterminate, disabled, onChange, id, title }) => {
  const checkboxRef = useRef(null);

  useEffect(() => {
    if (checkboxRef.current) {
      checkboxRef.current.indeterminate = Boolean(indeterminate);
    }
  }, [indeterminate]);

  return (
    <input
      ref={checkboxRef}
      type="checkbox"
      id={id}
      checked={checked}
      disabled={disabled}
      onChange={onChange}
      title={title}
      className="employee-table__tree-checkbox"
    />
  );
};

export const RolePermissionTree = ({
  permissions = [],
  idPrefix = 'tree',
  disabled = false,
  onChange,
  onTogglePermission,
  t,
}) => {
  const language = useLanguage();
  const [liveMarkets, setLiveMarkets] = useState([]);
  const [liveMarketsError, setLiveMarketsError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetchRoleLiveMarkets(controller.signal)
      .then((markets) => {
        if (!controller.signal.aborted) setLiveMarkets(markets);
      })
      .catch(() => {
        if (!controller.signal.aborted) setLiveMarketsError(true);
      });
    return () => controller.abort();
  }, []);

  const regionNames = useMemo(() => new Intl.DisplayNames([language], { type: 'region' }), [language]);
  const markets = [...new Set([...liveMarkets, ...permissions.map(liveMarketFromPermission).filter(Boolean)])]
    .map((code) => ({
      key: liveMarketPermission(code),
      label: code === 'unknown' ? t('liveAnalytics.unknownMarket') : regionNames.of(code),
    }))
    .sort((left, right) => left.label.localeCompare(right.label, language));
  const groups = PERMISSION_GROUPS.map((group) => group.key === 'shop' ? {
    ...group,
    items: group.items.map((item) => item.key === 'live' ? { ...item, permissions: [...item.permissions, ...markets] } : item),
  } : group);
  const fullLiveAccess = permissions.includes(LIVE_VIEW_PERMISSION);
  const selectedMarkets = markets.filter(({ key }) => permissions.includes(key)).map(({ label }) => label);
  const liveScope = fullLiveAccess ? t('rolePermissions.allMarkets') : selectedMarkets.join(', ');
  const includesPermission = (key) => permissions.includes(key) || (fullLiveAccess && Boolean(liveMarketFromPermission(key)));
  const togglePermission = (key, checked) => {
    if (checked && key === LIVE_VIEW_PERMISSION) {
      onChange?.([...permissions.filter((permission) => !liveMarketFromPermission(permission)), key]);
    } else if (checked && liveMarketFromPermission(key)) {
      onChange?.([...permissions.filter((permission) => permission !== LIVE_VIEW_PERMISSION), key]);
    } else {
      onTogglePermission?.(key, checked);
    }
  };

  const [expandedGroups, setExpandedGroups] = useState(() => new Set());
  const [expandedPages, setExpandedPages] = useState(() => new Set());

  const toggleGroupExpand = (groupKey) => {
    setExpandedGroups((current) => {
      const next = new Set(current);
      if (next.has(groupKey)) next.delete(groupKey);
      else next.add(groupKey);
      return next;
    });
  };

  const togglePageExpand = (pageCompositeKey) => {
    setExpandedPages((current) => {
      const next = new Set(current);
      if (next.has(pageCompositeKey)) next.delete(pageCompositeKey);
      else next.add(pageCompositeKey);
      return next;
    });
  };

  // Group toggle
  const handleGroupToggle = (group, checked) => {
    if (disabled || !onChange) return;
    const groupKeys = group.items.flatMap((item) => item.permissions.map((p) => p.key));
    if (checked) {
      const includeAllMarkets = groupKeys.includes(LIVE_VIEW_PERMISSION);
      const next = new Set([...permissions, ...groupKeys].filter((key) => !includeAllMarkets || !liveMarketFromPermission(key)));
      groupKeys.forEach((key) => {
        if (DEPENDENT_VIEWS[key]) next.add(DEPENDENT_VIEWS[key]);
      });
      onChange([...next]);
    } else {
      const toRemove = new Set(groupKeys);
      groupKeys.forEach((key) => {
        (DEPENDENT_ACTIONS[key] || []).forEach((action) => toRemove.add(action));
      });
      onChange(permissions.filter((p) => !toRemove.has(p)));
    }
  };

  // Page toggle
  const handlePageToggle = (item, checked) => {
    if (disabled || !onChange) return;
    const itemKeys = item.permissions.map((p) => p.key);
    if (checked) {
      const includeAllMarkets = itemKeys.includes(LIVE_VIEW_PERMISSION);
      const next = new Set([...permissions, ...itemKeys].filter((key) => !includeAllMarkets || !liveMarketFromPermission(key)));
      itemKeys.forEach((key) => {
        if (DEPENDENT_VIEWS[key]) next.add(DEPENDENT_VIEWS[key]);
      });
      onChange([...next]);
    } else {
      const toRemove = new Set(itemKeys);
      itemKeys.forEach((key) => {
        (DEPENDENT_ACTIONS[key] || []).forEach((action) => toRemove.add(action));
      });
      onChange(permissions.filter((p) => !toRemove.has(p)));
    }
  };

  const allKeys = groups.flatMap((group) => group.items.flatMap((item) => item.permissions.map(({ key }) => key)));
  const totalSelectedCount = allKeys.filter(includesPermission).length;
  const totalCount = allKeys.length;

  const renderPermission = (permission) => {
    const { key, label, labelKey } = permission;
    const checked = permissions.includes(key);
    const inputId = `${idPrefix}-leaf-${key}`;
    const isManageAction = ['.manage', '.invite', '.message'].some((suffix) => key.endsWith(suffix));

    return (
      <label
        className={`employee-table__tree-row employee-table__tree-row--leaf ${checked ? 'is-checked' : ''}`}
        key={key}
        htmlFor={inputId}
        title={key}
      >
        <div className="employee-table__tree-checkbox-wrap">
          <input
            type="checkbox"
            id={inputId}
            checked={checked}
            disabled={disabled}
            onChange={(event) => togglePermission(key, event.target.checked)}
            className="employee-table__tree-checkbox"
          />
        </div>
        <div className="employee-table__tree-leaf-label-wrap">
          <span className="employee-table__tree-leaf-title" id={`${inputId}-title`}>{label || t(labelKey)}</span>
          {isManageAction ? <span className="employee-table__tree-leaf-type-badge">{t('rolePermissions.write')}</span> : null}
        </div>
      </label>
    );
  };

  return (
    <div className="employee-table__permission-tree-container">
      {/* Summary status bar */}
      <div className="employee-table__tree-status-bar">
        <span className="employee-table__tree-badge-total">
          {t('rolePermissions.selectedSummary', { selected: totalSelectedCount, total: totalCount }) ||
            `Đã chọn ${totalSelectedCount}/${totalCount} quyền`}
        </span>
        {liveScope ? <span className="employee-table__tree-live-scope">{t('rolePermissions.live')} · {liveScope}</span> : null}
        {disabled ? (
          <span className="employee-table__tree-disabled-hint">
            (Vai trò hệ thống - không thể sửa quyền)
          </span>
        ) : null}
      </div>

      {/* Tree Node Hierarchy (Branch Lines without folder icons) */}
      <div className="employee-table__tree-scroll-area">
        <div className="employee-table__tree-root">
          {groups.map((group) => {
              const isGroupExpanded = expandedGroups.has(group.key);
              const groupAllKeys = group.items.flatMap((item) =>
                item.permissions.map((p) => p.key),
              );
              const groupSelectedKeys = groupAllKeys.filter(includesPermission);
              const isGroupAllChecked =
                groupSelectedKeys.length === groupAllKeys.length && groupAllKeys.length > 0;
              const isGroupIndeterminate =
                groupSelectedKeys.length > 0 && groupSelectedKeys.length < groupAllKeys.length;

              return (
                <div
                  className={`employee-table__tree-group-node ${isGroupExpanded ? 'is-expanded' : 'is-collapsed'}`}
                  key={group.key}
                >
                  {/* Group Row (Level 1) */}
                  <div className="employee-table__tree-row employee-table__tree-row--group">
                    <button
                      type="button"
                      className="employee-table__tree-chevron-btn"
                      onClick={() => toggleGroupExpand(group.key)}
                      aria-label={isGroupExpanded ? 'Thu gọn nhóm' : 'Mở rộng nhóm'}
                      aria-expanded={isGroupExpanded}
                    >
                      {isGroupExpanded ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                    </button>

                    <label className="employee-table__tree-checkbox-wrap">
                      <TreeCheckbox
                        id={`${idPrefix}-group-${group.key}`}
                        checked={isGroupAllChecked}
                        indeterminate={isGroupIndeterminate}
                        disabled={disabled}
                        onChange={(e) => handleGroupToggle(group, e.target.checked)}
                      />
                    </label>

                    <div
                      className="employee-table__tree-label-wrap"
                      onClick={() => toggleGroupExpand(group.key)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') toggleGroupExpand(group.key);
                      }}
                    >
                      <strong className="employee-table__tree-title">{t(group.labelKey)}</strong>
                    </div>

                    <span
                      className={`employee-table__tree-count-badge ${isGroupAllChecked ? 'is-full' : isGroupIndeterminate ? 'is-partial' : ''}`}
                    >
                      {groupSelectedKeys.length}/{groupAllKeys.length}
                    </span>
                  </div>

                  {/* Group Children (Pages / Level 2) */}
                  {isGroupExpanded ? (
                    <div className="employee-table__tree-children employee-table__tree-children--group">
                      {group.items.map((item) => {
                        const pageCompositeKey = `${group.key}:${item.key}`;
                        const isPageExpanded = expandedPages.has(pageCompositeKey);
                        const pageAllKeys = item.permissions.map((p) => p.key);
                        const pageSelectedKeys = pageAllKeys.filter(includesPermission);
                        const isPageAllChecked =
                          pageSelectedKeys.length === pageAllKeys.length && pageAllKeys.length > 0;
                        const isPageIndeterminate =
                          pageSelectedKeys.length > 0 &&
                          pageSelectedKeys.length < pageAllKeys.length;

                        return (
                          <div
                            className={`employee-table__tree-page-node ${isPageExpanded ? 'is-expanded' : 'is-collapsed'}`}
                            key={item.key}
                          >
                            {/* Page Row (Level 2) */}
                            <div className="employee-table__tree-row employee-table__tree-row--page">
                              <button
                                type="button"
                                className="employee-table__tree-chevron-btn"
                                onClick={() => togglePageExpand(pageCompositeKey)}
                                aria-label={isPageExpanded ? 'Thu gọn trang' : 'Mở rộng trang'}
                                aria-expanded={isPageExpanded}
                              >
                                {isPageExpanded ? (
                                  <ChevronDown size={14} />
                                ) : (
                                  <ChevronRight size={14} />
                                )}
                              </button>

                              <label className="employee-table__tree-checkbox-wrap">
                                <TreeCheckbox
                                  id={`${idPrefix}-page-${pageCompositeKey}`}
                                  checked={isPageAllChecked}
                                  indeterminate={isPageIndeterminate}
                                  disabled={disabled}
                                  onChange={(e) => handlePageToggle(item, e.target.checked)}
                                />
                              </label>

                              <div
                                className="employee-table__tree-label-wrap"
                                onClick={() => togglePageExpand(pageCompositeKey)}
                                role="button"
                                tabIndex={0}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ')
                                    togglePageExpand(pageCompositeKey);
                                }}
                              >
                                <span className="employee-table__tree-page-title">
                                  {t(item.labelKey)}
                                </span>
                              </div>

                              <span
                                className={`employee-table__tree-count-badge is-sub ${isPageAllChecked ? 'is-full' : isPageIndeterminate ? 'is-partial' : ''}`}
                              >
                                {pageSelectedKeys.length}/{pageAllKeys.length}
                              </span>
                            </div>

                            {/* Page Children (Leaf Permissions / Level 3) */}
                            {isPageExpanded ? (
                              <div className="employee-table__tree-children employee-table__tree-children--page">
                                {item.key === 'live' ? (
                                  <>
                                    {item.permissions.filter(({ key }) => key === LIVE_VIEW_PERMISSION).map(renderPermission)}
                                    {markets.length || liveMarketsError ? (
                                      <div
                                        className="employee-table__tree-children employee-table__tree-children--page"
                                        role="group"
                                        aria-labelledby={`${idPrefix}-leaf-${LIVE_VIEW_PERMISSION}-title`}
                                      >
                                        {markets.map(renderPermission)}
                                        {liveMarketsError ? <p role="alert">{t('rolePermissions.liveMarketsLoadError')}</p> : null}
                                      </div>
                                    ) : null}
                                  </>
                                ) : item.permissions.map(renderPermission)}
                              </div>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  };
