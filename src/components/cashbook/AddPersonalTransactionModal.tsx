import React, { useState } from 'react';
import { addPersonalAccountTransaction, transferBetweenAccounts } from '../../db/repositories';
import { Account, AccountTransactionType, Category } from '../../types';
import { X, ArrowRightLeft, TrendingUp, TrendingDown } from 'lucide-react';

interface AddPersonalTransactionModalProps {
  accounts: Account[];
  onClose: () => void;
  onSuccess?: () => void;
  defaultAccountId?: string;
}

export const AddPersonalTransactionModal: React.FC<AddPersonalTransactionModalProps> = ({
  accounts,
  onClose,
  onSuccess,
  defaultAccountId
}) => {
  const [activeTab, setActiveTab] = useState<'PERSONAL' | 'TRANSFER'>('PERSONAL');

  // Personal Transaction Form
  const [persAccountId, setPersAccountId] = useState<string>(
    defaultAccountId || accounts[0]?.id || ''
  );
  const [persType, setPersType] = useState<AccountTransactionType.INCOME_IN | AccountTransactionType.EXPENSE_OUT>(
    AccountTransactionType.INCOME_IN
  );
  const [persAmountRupees, setPersAmountRupees] = useState<string>('');
  const [persDescription, setPersDescription] = useState<string>('');
  const [persCategory, setPersCategory] = useState<Category>(Category.OTHER);

  // Transfer Form
  const [sourceAccountId, setSourceAccountId] = useState<string>(
    accounts[0]?.id || ''
  );
  const [targetAccountId, setTargetAccountId] = useState<string>(
    accounts[1]?.id || accounts[0]?.id || ''
  );
  const [transferAmountRupees, setTransferAmountRupees] = useState<string>('');
  const [transferNote, setTransferNote] = useState<string>('');

  const [errorMsg, setErrorMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handlePersonalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const rupees = parseFloat(persAmountRupees) || 0;
    const amountPaise = Math.round(rupees * 100);

    if (amountPaise <= 0) {
      setErrorMsg('Please enter a valid amount.');
      return;
    }
    if (!persDescription.trim()) {
      setErrorMsg('Please enter a description.');
      return;
    }
    if (!persAccountId) {
      setErrorMsg('Please select an account.');
      return;
    }

    setIsSubmitting(true);
    try {
      await addPersonalAccountTransaction(
        persAccountId,
        amountPaise,
        persType,
        persDescription.trim(),
        persCategory
      );
      if (onSuccess) onSuccess();
      onClose();
    } catch (err) {
      setErrorMsg((err as Error).message);
      setIsSubmitting(false);
    }
  };

  const handleTransferSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const rupees = parseFloat(transferAmountRupees) || 0;
    const amountPaise = Math.round(rupees * 100);

    if (amountPaise <= 0) {
      setErrorMsg('Please enter a valid transfer amount.');
      return;
    }
    if (sourceAccountId === targetAccountId) {
      setErrorMsg('Source and destination accounts must be different.');
      return;
    }

    setIsSubmitting(true);
    try {
      await transferBetweenAccounts(
        sourceAccountId,
        targetAccountId,
        amountPaise,
        transferNote.trim()
      );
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
          <h3>Log Personal Money Movement</h3>
          <button type="button" className="icon-btn-subtle" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        {/* Tab Switcher */}
        <div className="split-tabs mb-3">
          <button
            type="button"
            className={`split-tab ${activeTab === 'PERSONAL' ? 'active' : ''}`}
            onClick={() => setActiveTab('PERSONAL')}
          >
            Income / Personal Expense
          </button>
          <button
            type="button"
            className={`split-tab ${activeTab === 'TRANSFER' ? 'active' : ''}`}
            onClick={() => setActiveTab('TRANSFER')}
          >
            <ArrowRightLeft size={13} /> Account Transfer
          </button>
        </div>

        {errorMsg && <div className="error-banner">{errorMsg}</div>}

        {activeTab === 'PERSONAL' && (
          <form onSubmit={handlePersonalSubmit} className="modal-body-form">
            <div className="form-group">
              <label>Transaction Type</label>
              <div className="type-chips-row">
                <button
                  type="button"
                  className={`type-chip income ${persType === AccountTransactionType.INCOME_IN ? 'active' : ''}`}
                  onClick={() => setPersType(AccountTransactionType.INCOME_IN)}
                >
                  <TrendingUp size={14} /> Deposit / Income (+)
                </button>
                <button
                  type="button"
                  className={`type-chip expense ${persType === AccountTransactionType.EXPENSE_OUT ? 'active' : ''}`}
                  onClick={() => setPersType(AccountTransactionType.EXPENSE_OUT)}
                >
                  <TrendingDown size={14} /> Personal Expense (-)
                </button>
              </div>
            </div>

            <div className="form-group">
              <label>Target Account</label>
              <select
                value={persAccountId}
                onChange={(e) => setPersAccountId(e.target.value)}
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.type})
                  </option>
                ))}
              </select>
            </div>

            <div className="form-row two-col">
              <div className="form-group">
                <label>Amount (₹) *</label>
                <input
                  type="number"
                  step="0.01"
                  placeholder="0.00"
                  value={persAmountRupees}
                  onChange={(e) => setPersAmountRupees(e.target.value)}
                  className="num-mono"
                  autoFocus
                  required
                />
              </div>
              <div className="form-group">
                <label>Category</label>
                <select
                  value={persCategory}
                  onChange={(e) => setPersCategory(e.target.value as Category)}
                >
                  {Object.values(Category).map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="form-group">
              <label>Description *</label>
              <input
                type="text"
                placeholder="e.g. Salary, Amazon Personal Shopping, Cash Deposit"
                value={persDescription}
                onChange={(e) => setPersDescription(e.target.value)}
                required
              />
            </div>

            <div className="modal-actions">
              <button type="button" className="btn-secondary" onClick={onClose}>
                Cancel
              </button>
              <button type="submit" className="btn-primary" disabled={isSubmitting}>
                {isSubmitting ? 'Saving...' : 'Save Entry'}
              </button>
            </div>
          </form>
        )}

        {activeTab === 'TRANSFER' && (
          <form onSubmit={handleTransferSubmit} className="modal-body-form">
            <div className="form-group">
              <label>From (Source Account)</label>
              <select
                value={sourceAccountId}
                onChange={(e) => setSourceAccountId(e.target.value)}
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.type})
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label>To (Destination Account)</label>
              <select
                value={targetAccountId}
                onChange={(e) => setTargetAccountId(e.target.value)}
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.type})
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label>Transfer Amount (₹) *</label>
              <input
                type="number"
                step="0.01"
                placeholder="0.00"
                value={transferAmountRupees}
                onChange={(e) => setTransferAmountRupees(e.target.value)}
                className="num-mono"
                required
              />
            </div>

            <div className="form-group">
              <label>Note / Reason (Optional)</label>
              <input
                type="text"
                placeholder="e.g. ATM Cash Withdrawal, Bank to Paytm Transfer"
                value={transferNote}
                onChange={(e) => setTransferNote(e.target.value)}
              />
            </div>

            <div className="modal-actions">
              <button type="button" className="btn-secondary" onClick={onClose}>
                Cancel
              </button>
              <button type="submit" className="btn-primary" disabled={isSubmitting}>
                {isSubmitting ? 'Transferring...' : 'Execute Transfer'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
