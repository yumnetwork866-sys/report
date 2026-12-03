import React, { useEffect, useRef } from 'react';
import { Check, LoaderCircle, X } from 'lucide-react';
import { createRoleKey } from '../utils/employeeUtils';
import { RolePermissionTree } from './RolePermissionTree';

function RoleNameInput({ id, value, saving, onChange, t }) {
  return (
    <div className="field">
      <label htmlFor={id}>{t('users.roleName')}</label>
      <input
        id={id}
        value={value}
        required
        maxLength={100}
        readOnly={saving}
        onChange={(event) => onChange(event.target.value)}
        placeholder={t('users.rolePlaceholder')}
      />
    </div>
  );
}

export function RoleForm({
  creating = false, form, setForm, saving, hasChanges = false, onClose, onSubmit, onTogglePermission, t,
}) {
  return (
    <form className="employee-table__role-form" onSubmit={onSubmit}>
      {creating ? (
        <RoleNameInput
          id="role-create-label"
          value={form.label}
          saving={saving}
          onChange={(label) => setForm((current) => ({ ...current, label, key: createRoleKey(label) }))}
          t={t}
        />
      ) : null}
      <div className="field">
        <RolePermissionTree
          permissions={form.permissions}
          disabled={form.isSystem}
          idPrefix={creating ? 'role-create-tree' : undefined}
          onChange={(permissions) => setForm((current) => ({ ...current, permissions }))}
          onTogglePermission={onTogglePermission}
          t={t}
        />
      </div>
      <div className="actions">
        {!creating && hasChanges ? <span className="employee-table__role-unsaved">{t('users.roleUnsaved')}</span> : null}
        {creating ? (
          <button className="button button--ghost" type="button" onClick={onClose} disabled={saving}>
            {t('common.cancel')}
          </button>
        ) : null}
        <button className="button" type="submit" disabled={saving || (!creating && !hasChanges)}>
          {t(saving ? 'users.saving' : creating ? 'users.createRole' : 'users.save')}
        </button>
      </div>
    </form>
  );
}

function RoleDialog({ title, error, onClose, saving, t, children }) {
  const dialogRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    const opener = document.activeElement;
    dialog.showModal();
    dialog.querySelector('input')?.focus();
    return () => {
      dialog.close();
      opener?.focus();
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="modal-card employee-table__role-modal"
      aria-labelledby="role-editor-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div className="employee-table__modal-header employee-table__modal-header--roles">
        <h2 id="role-editor-title">{title}</h2>
        <button className="employee-table__modal-close" type="button" onClick={onClose} disabled={saving} aria-label={t('common.close')}>
          <X size={18} aria-hidden="true" />
        </button>
      </div>
      {error ? <div className="employee-table__inline-error empty-state empty-state--compact" role="alert">{error}</div> : null}
      {children}
    </dialog>
  );
}

export function RoleEditor({ error, onClose, saving, t, ...formProps }) {
  return (
    <RoleDialog title={t('users.addRole')} error={error} onClose={onClose} saving={saving} t={t}>
      <RoleForm {...formProps} creating onClose={onClose} saving={saving} t={t} />
    </RoleDialog>
  );
}

export function RoleRenameEditor({ className, form, setForm, error, onClose, onSubmit, saving, t }) {
  const inputRef = useRef(null);
  const label = form.label.trim();

  useEffect(() => {
    inputRef.current.focus();
    inputRef.current.select();
    return () => {
      document.getElementById(`role-actions-button-${form.key}`)?.focus();
    };
  }, [form.key]);

  return (
    <div className={className}>
      <form
        className="employee-table__role-rename-form"
        onSubmit={onSubmit}
        onKeyDown={(event) => {
          if (event.key !== 'Escape' || event.nativeEvent.isComposing) return;
          event.preventDefault();
          onClose();
        }}
      >
        <input
          ref={inputRef}
          value={form.label}
          onChange={(event) => {
            const name = event.target.value;
            setForm((current) => ({ ...current, label: name }));
          }}
          aria-label={t('users.roleName')}
          aria-describedby={error ? 'role-rename-error' : undefined}
          aria-invalid={error ? true : undefined}
          maxLength={100}
          readOnly={saving}
          required
        />
        <button
          className="employee-table__role-actions-trigger employee-table__role-rename-save"
          type="submit"
          disabled={saving || !label || label === form.originalLabel}
          aria-label={t(saving ? 'users.saving' : 'users.save')}
        >
          {saving ? <LoaderCircle size={16} aria-hidden="true" /> : <Check size={16} aria-hidden="true" />}
        </button>
        <button className="employee-table__role-actions-trigger" type="button" onClick={onClose} disabled={saving} aria-label={t('common.cancel')}>
          <X size={16} aria-hidden="true" />
        </button>
        {error ? <span id="role-rename-error" className="employee-table__role-rename-error" role="alert">{error}</span> : null}
      </form>
    </div>
  );
}
