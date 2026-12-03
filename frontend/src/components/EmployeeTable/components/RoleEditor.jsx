import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { createRoleKey } from '../utils/employeeUtils';
import { RolePermissionTree } from './RolePermissionTree';

export function RoleForm({
  creating = false, nameRef, form, setForm, saving, hasChanges = false, onClose, onSubmit, onTogglePermission, t,
}) {
  const nameId = creating ? 'role-create-label' : 'role-label';

  return (
    <form className="employee-table__role-form" onSubmit={onSubmit}>
      <div className="field">
        <label htmlFor={nameId}>{t('users.roleName')}</label>
        <input
          ref={nameRef}
          id={nameId}
          value={form.label}
          required
          readOnly={saving}
          onChange={(event) => {
            const label = event.target.value;
            setForm((current) => ({ ...current, label, key: creating ? createRoleKey(label) : current.key }));
          }}
          placeholder={t('users.rolePlaceholder')}
        />
      </div>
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
        <button className="button button--ghost" type="button" onClick={onClose} disabled={saving}>
          {t(creating ? 'common.cancel' : 'users.cancelEdit')}
        </button>
        <button className="button" type="submit" disabled={saving || (!creating && !hasChanges)}>
          {t(saving ? 'users.saving' : creating ? 'users.createRole' : 'users.save')}
        </button>
      </div>
    </form>
  );
}

export function RoleEditor({ error, onClose, saving, t, ...formProps }) {
  const dialogRef = useRef(null);
  const nameRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    const opener = document.activeElement;
    dialog.showModal();
    nameRef.current.focus();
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
        <h2 id="role-editor-title">{t('users.addRole')}</h2>
        <button className="employee-table__modal-close" type="button" onClick={onClose} disabled={saving} aria-label={t('common.close')}>
          <X size={18} aria-hidden="true" />
        </button>
      </div>
      {error ? <div className="employee-table__inline-error empty-state empty-state--compact" role="alert">{error}</div> : null}
      <RoleForm {...formProps} creating nameRef={nameRef} onClose={onClose} saving={saving} t={t} />
    </dialog>
  );
}
