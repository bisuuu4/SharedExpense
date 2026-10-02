import React, { useState } from 'react';
import { addAccount, updateAccount } from '../../db/repositories';
import { Account, AccountType } from '../../types';
import { X, Landmark, Wallet, CreditCard, Check } from 'lucide-react';

interface AddAccountModalProps {
  onClose: () => void;
  editAccount?: Account | null;
  onSuccess?: () => void;
}

const COLOR_OPTIONS = ['#00F0FF', '#00FF66', '#F59E0B', '#9D00FF', '#FF007F', '#FF6B00'];

export const AddAccountModal: React.FC<AddAccountModalProps> = ({ onClose, editAccount, onSuccess }) => {
  const [name, setName] = useState(editAccount ? editAccount.name : '');
  const [type, setType] = useState<AccountType>(editAccount ? editAccount.type : 'BANK');
  const [initialBalanceRupees, setInitialBalanceRupees] = useState(
    editAccount ? (editAccount.initialBalancePaise / 100).toString() : '0'
  );
  const [colorHex, setColorHex] = useState(editAccount ? editAccount.colorHex : '#00F0FF');
  const [isDefaultPrimary, setIsDefaultPrimary] = useState(editAccount ? editAccount.isDefaultPrimary : false);
  const [errorMsg, setErrorMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setErrorMsg('Account name is required.');
      return;
    }

    const rupees = parseFloat(initialBalanceRupees) || 0;
    const safeInitialPaise = Math.round(rupees * 100);

    setIsSubmitting(true);
    try {
      if (editAccount) {
        await updateAccount(editAccount.id, {
          name: name.trim(),
          type,
          colorHex,
          initialBalancePaise: safeInitialPaise,
          isDefaultPrimary
        });
      } else {
        await addAccount({
          name: name.trim(),
          type,
          colorHex,
          initialBalancePaise: safeInitialPaise,
          isDefaultPrimary
        });
      }
      if (onSuccess) onSuccess();
      onClose();
    } catch (err) {
      setErrorMsg((err as Error).message);
      setIsSubmitting(false);
    }
  };

  return (
    <div className="modal-overlay">
      <div className="modal-content cozy-card">
        <div className="modal-header">
          <h3>{editAccount ? 'Edit Account' : 'Add Financial Account'}</h3>
          <button type="button" className="icon-btn-subtle" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        {errorMsg && <div className="error-banner">{errorMsg}</div>}

        <form onSubmit={handleSubmit} className="modal-body-form">
          <div className="form-group">
            <label>Account Name *</label>
            <input
              type="text"
              placeholder="e.g. SBI Bank, HDFC, Cash Wallet, PhonePe"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus
              required
            />
          </div>

          <div className="form-group">
            <label>Account Type</label>
            <div className="type-chips-row">
              <button
                type="button"
                className={`type-chip ${type === 'BANK' ? 'active' : ''}`}
                onClick={() => setType('BANK')}
              >
                <Landmark size={14} /> Bank Account
              </button>
              <button
                type="button"
                className={`type-chip ${type === 'CASH' ? 'active' : ''}`}
                onClick={() => setType('CASH')}
              >
                <Wallet size={14} /> Cash Wallet
              </button>
              <button
                type="button"
                className={`type-chip ${type === 'WALLET' ? 'active' : ''}`}
                onClick={() => setType('WALLET')}
              >
                <CreditCard size={14} /> Digital Wallet / UPI
              </button>
            </div>
          </div>

          <div className="form-group">
            <label>Initial Starting Balance (₹)</label>
            <input
              type="number"
              step="0.01"
              placeholder="0.00"
              value={initialBalanceRupees}
              onChange={(e) => setInitialBalanceRupees(e.target.value)}
              className="num-mono"
            />
            <span className="hint-text text-xs">Set to ₹0.00 if starting fresh</span>
          </div>

          <div className="form-group">
            <label>Theme Color</label>
            <div className="color-picker-row">
              {COLOR_OPTIONS.map((c) => (
                <button
                  key={c}
                  type="button"
                  className={`color-dot-btn ${colorHex === c ? 'selected' : ''}`}
                  style={{ backgroundColor: c }}
                  onClick={() => setColorHex(c)}
                >
                  {colorHex === c && <Check size={14} color="#000" />}
                </button>
              ))}
            </div>
          </div>

          <div className="form-group checkbox-row">
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={isDefaultPrimary}
                onChange={(e) => setIsDefaultPrimary(e.target.checked)}
              />
              <span>Set as Default Primary Account (auto-selected when logging expenses)</span>
            </label>
          </div>

          <div className="modal-actions">
            <button type="button" className="btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={isSubmitting}>
              {isSubmitting ? 'Saving...' : editAccount ? 'Update Account' : 'Create Account'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
