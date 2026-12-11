import React, { useMemo, useState } from 'react';
import {
  clearPersonHistory,
  computeClearHistoryPreview
} from '../../db/repositories';
import { findLastSettledCheckpointTimestamp } from '../../domain/balanceEngine';
import { formatINR } from '../../domain/currencyUtils';
import { ME_ID, Person, Transaction, TransactionType } from '../../types';
import { ShieldCheck, Trash2, X } from 'lucide-react';
import './ClearHistoryModal.css';

type ClearScope = 'CHECKPOINT' | 'MONTH' | 'RANGE' | 'ALL';

interface ClearHistoryModalProps {
  person: Person;
  transactions: Transaction[];
  onClose: () => void;
  onCleared: (message: string) => void;
}

interface MonthOption {
  key: string; // YYYY-MM
  label: string;
  startTimestamp: number;
  endTimestamp: number;
}

export const ClearHistoryModal: React.FC<ClearHistoryModalProps> = ({
  person,
  transactions,
  onClose,
  onCleared
}) => {
  const checkpointTimestamp = useMemo(
    () => findLastSettledCheckpointTimestamp(person.id, transactions),
    [person.id, transactions]
  );

  const availableMonths = useMemo<MonthOption[]>(() => {
    const monthMap = new Map<string, MonthOption>();
    for (const tx of transactions) {
      if (tx.isSystemAnchor || tx.type === TransactionType.BALANCE_ANCHOR) continue;
      if (tx.clearedForPersonIds?.includes(person.id)) continue;
      const involvesPerson =
        (tx.payerId === person.id && tx.receiverId === ME_ID) ||
        (tx.payerId === ME_ID && tx.receiverId === person.id);
      if (!involvesPerson) continue;

      const d = new Date(tx.dateTimestamp);
      const year = d.getFullYear();
      const month = d.getMonth();
      const key = `${year}-${String(month + 1).padStart(2, '0')}`;
      if (!monthMap.has(key)) {
        const startTimestamp = new Date(year, month, 1, 0, 0, 0, 0).getTime();
        const endTimestamp = new Date(year, month + 1, 0, 23, 59, 59, 999).getTime();
        const label = d.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
        monthMap.set(key, { key, label, startTimestamp, endTimestamp });
      }
    }
    return Array.from(monthMap.values()).sort((a, b) => b.key.localeCompare(a.key));
  }, [person.id, transactions]);

  const [scope, setScope] = useState<ClearScope>('CHECKPOINT');
  const [selectedMonthKey, setSelectedMonthKey] = useState<string>(
    availableMonths[0]?.key || ''
  );
  const [startDateStr, setStartDateStr] = useState<string>('');
  const [endDateStr, setEndDateStr] = useState<string>('');
  const [clearExpenses, setClearExpenses] = useState<boolean>(true);
  const [deleteSettlements, setDeleteSettlements] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');

  const { startTimestamp, endTimestamp, scopeValid } = useMemo(() => {
    if (scope === 'CHECKPOINT') {
      if (checkpointTimestamp === null) {
        return { startTimestamp: undefined, endTimestamp: -1, scopeValid: false };
      }
      return { startTimestamp: undefined, endTimestamp: checkpointTimestamp, scopeValid: true };
    }
    if (scope === 'MONTH') {
      const m = availableMonths.find((opt) => opt.key === selectedMonthKey);
      if (!m) {
        return { startTimestamp: undefined, endTimestamp: -1, scopeValid: false };
      }
      return { startTimestamp: m.startTimestamp, endTimestamp: m.endTimestamp, scopeValid: true };
    }
    if (scope === 'RANGE') {
      const start = startDateStr ? new Date(`${startDateStr}T00:00:00`).getTime() : undefined;
      const end = endDateStr ? new Date(`${endDateStr}T23:59:59.999`).getTime() : undefined;
      if (start === undefined && end === undefined) {
        return { startTimestamp: undefined, endTimestamp: -1, scopeValid: false };
      }
      if (start !== undefined && end !== undefined && start > end) {
        return { startTimestamp: start, endTimestamp: end, scopeValid: false };
      }
      return { startTimestamp: start, endTimestamp: end, scopeValid: true };
    }
    return { startTimestamp: undefined, endTimestamp: undefined, scopeValid: true };
  }, [scope, checkpointTimestamp, availableMonths, selectedMonthKey, startDateStr, endDateStr]);

  const preview = useMemo(() => {
    if (!scopeValid) {
      const current = computeClearHistoryPreview(person, transactions, {
        clearExpenses: false,
        deleteSettlements: false
      });
      return { expensesCount: 0, settlementsCount: 0, currentBalancePaise: current.currentBalancePaise };
    }
    return computeClearHistoryPreview(person, transactions, {
      startTimestamp,
      endTimestamp,
      clearExpenses,
      deleteSettlements
    });
  }, [person, transactions, scopeValid, startTimestamp, endTimestamp, clearExpenses, deleteSettlements]);

  const totalAffected = preview.expensesCount + preview.settlementsCount;
  const lockedBalanceText = formatINR(Math.abs(preview.currentBalancePaise));

  const handleConfirm = async () => {
    if (!scopeValid || totalAffected === 0 || isSubmitting) return;
    setErrorMsg('');
    setIsSubmitting(true);
    try {
      const res = await clearPersonHistory({
        personId: person.id,
        startTimestamp,
        endTimestamp,
        clearExpenses,
        deleteSettlements
      });
      onCleared(
        `Cleared ${res.clearedExpensesCount} expense(s) & deleted ${res.deletedSettlementsCount} settlement(s). Balance preserved.`
      );
      onClose();
    } catch (err) {
      setErrorMsg((err as Error).message || 'Failed to clear history.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="clear-history-card cozy-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>Clear History &bull; {person.name}</h3>
          <button type="button" onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </div>

        {/* Scope Selector */}
        <div className="ch-section">
          <span className="ch-label">Cleanup Scope</span>
          <div className="ch-scope-list">
            <label className={`ch-scope-option ${scope === 'CHECKPOINT' ? 'active' : ''}`}>
              <input
                type="radio"
                name="clearScope"
                checked={scope === 'CHECKPOINT'}
                onChange={() => setScope('CHECKPOINT')}
              />
              <div className="ch-scope-text">
                <span className="ch-scope-title">Up to last ₹0 settled checkpoint</span>
                <span className="ch-scope-sub">
                  {checkpointTimestamp !== null
                    ? `Up to ${new Date(checkpointTimestamp).toLocaleDateString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric'
                      })}`
                    : 'No ₹0 settled checkpoint found yet'}
                </span>
              </div>
            </label>

            <label className={`ch-scope-option ${scope === 'MONTH' ? 'active' : ''}`}>
              <input
                type="radio"
                name="clearScope"
                checked={scope === 'MONTH'}
                onChange={() => setScope('MONTH')}
              />
              <div className="ch-scope-text" style={{ width: '100%' }}>
                <span className="ch-scope-title">Specific Month</span>
                {scope === 'MONTH' && (
                  <div className="ch-sub-control" onClick={(e) => e.stopPropagation()}>
                    {availableMonths.length === 0 ? (
                      <span className="ch-scope-sub">No months with history available</span>
                    ) : (
                      <select
                        value={selectedMonthKey}
                        onChange={(e) => setSelectedMonthKey(e.target.value)}
                      >
                        {availableMonths.map((m) => (
                          <option key={m.key} value={m.key}>
                            {m.label}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                )}
              </div>
            </label>

            <label className={`ch-scope-option ${scope === 'RANGE' ? 'active' : ''}`}>
              <input
                type="radio"
                name="clearScope"
                checked={scope === 'RANGE'}
                onChange={() => setScope('RANGE')}
              />
              <div className="ch-scope-text" style={{ width: '100%' }}>
                <span className="ch-scope-title">Custom Date Range</span>
                {scope === 'RANGE' && (
                  <div className="ch-sub-control" onClick={(e) => e.stopPropagation()}>
                    <div className="ch-date-row">
                      <label className="ch-date-field">
                        <span>Start Date</span>
                        <input
                          type="date"
                          value={startDateStr}
                          onChange={(e) => setStartDateStr(e.target.value)}
                        />
                      </label>
                      <label className="ch-date-field">
                        <span>End Date</span>
                        <input
                          type="date"
                          value={endDateStr}
                          onChange={(e) => setEndDateStr(e.target.value)}
                        />
                      </label>
                    </div>
                  </div>
                )}
              </div>
            </label>

            <label className={`ch-scope-option ${scope === 'ALL' ? 'active' : ''}`}>
              <input
                type="radio"
                name="clearScope"
                checked={scope === 'ALL'}
                onChange={() => setScope('ALL')}
              />
              <div className="ch-scope-text">
                <span className="ch-scope-title">All History with {person.name}</span>
                <span className="ch-scope-sub">Clears all visible entries while locking active balance</span>
              </div>
            </label>
          </div>
        </div>

        {/* Options Checkboxes */}
        <div className="ch-section">
          <span className="ch-label">What to Clear</span>
          <div className="ch-checkbox-list">
            <label className="ch-checkbox-row">
              <input
                type="checkbox"
                checked={clearExpenses}
                onChange={(e) => setClearExpenses(e.target.checked)}
              />
              <span>Clear shared expenses</span>
            </label>
            <label className="ch-checkbox-row">
              <input
                type="checkbox"
                checked={deleteSettlements}
                onChange={(e) => setDeleteSettlements(e.target.checked)}
              />
              <span>Also delete settlement receipts in this period</span>
            </label>
          </div>
        </div>

        {/* Live Preview Box */}
        <div className="ch-preview-box">
          <div className="ch-preview-counts">
            <strong className="num-mono">{preview.expensesCount}</strong> shared expense
            {preview.expensesCount === 1 ? '' : 's'} will be cleared,{' '}
            <strong className="num-mono">{preview.settlementsCount}</strong> settlement
            {preview.settlementsCount === 1 ? '' : 's'} will be deleted.
          </div>
          <div className="ch-safety-badge">
            <ShieldCheck size={16} />
            <span>
              Live balance impact: ₹0 (Current balance locked at {lockedBalanceText})
            </span>
          </div>
        </div>

        {errorMsg && <div className="ch-error">{errorMsg}</div>}

        <div className="modal-actions">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn-danger"
            disabled={!scopeValid || totalAffected === 0 || isSubmitting}
            onClick={handleConfirm}
          >
            <Trash2 size={16} />
            {isSubmitting ? 'Clearing...' : 'Confirm Clear'}
          </button>
        </div>
      </div>
    </div>
  );
};
