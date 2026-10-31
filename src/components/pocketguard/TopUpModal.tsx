import React, { useState } from 'react';
import { X, ArrowUpRight, IndianRupee, Calendar, AlertCircle } from 'lucide-react';
import { addTopUp } from '../../db/budgetRepository';
import { rupeesToPaise } from '../../domain/currencyUtils';
import './PocketGuardModals.css';

interface TopUpModalProps {
  budgetId: string;
  onClose: () => void;
  onAdded?: () => void;
}

function formatLocalDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const TopUpModal: React.FC<TopUpModalProps> = ({ budgetId, onClose, onAdded }) => {
  const todayStr = formatLocalDate(new Date());

  const [amountRupees, setAmountRupees] = useState('');
  const [label, setLabel] = useState('Extra from Dad');
  const [dateStr, setDateStr] = useState(todayStr);

  const [errorMsg, setErrorMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const paise = rupeesToPaise(amountRupees);
    if (paise <= 0) {
      setErrorMsg('Please enter a valid top-up amount');
      return;
    }

    const timestamp = dateStr ? new Date(`${dateStr}T12:00:00`).getTime() : Date.now();

    setIsSubmitting(true);
    try {
      await addTopUp(budgetId, paise, label.trim() || 'Top-Up', timestamp);
      if (onAdded) onAdded();
      onClose();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to add top-up');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="pg-modal-overlay">
      <div className="pg-modal-card pg-modal-sm">
        <div className="pg-modal-header">
          <div className="pg-modal-title-group">
            <ArrowUpRight size={20} className="pg-green-icon" />
            <h3>Top-Up Allowance</h3>
          </div>
          <button className="pg-close-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="pg-modal-form">
          {errorMsg && (
            <div className="pg-error-banner">
              <AlertCircle size={16} />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="pg-form-group">
            <label>Additional Amount</label>
            <div className="pg-input-with-prefix">
              <IndianRupee size={18} className="pg-input-prefix" />
              <input
                type="number"
                step="any"
                min="1"
                placeholder="2000"
                value={amountRupees}
                onChange={(e) => setAmountRupees(e.target.value)}
                autoFocus
                required
              />
            </div>
            <p className="pg-field-tip">Instantly expands your spendable balance</p>
          </div>

          <div className="pg-form-group">
            <label>Note / Source</label>
            <input
              type="text"
              placeholder="e.g. Extra from Dad, Bonus"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              required
            />
          </div>

          <div className="pg-form-group">
            <label>Received Date</label>
            <div className="pg-input-with-prefix">
              <Calendar size={16} className="pg-input-prefix" />
              <input
                type="date"
                value={dateStr}
                onChange={(e) => setDateStr(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="pg-modal-actions">
            <button type="button" className="pg-btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="pg-btn-primary" disabled={isSubmitting}>
              {isSubmitting ? 'Adding...' : 'Add Funds'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
