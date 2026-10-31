import React, { useState } from 'react';
import { X, Lock, IndianRupee, AlertCircle } from 'lucide-react';
import { addReservedExpense } from '../../db/budgetRepository';
import { rupeesToPaise } from '../../domain/currencyUtils';
import './PocketGuardModals.css';

interface AddReservedModalProps {
  budgetId: string;
  onClose: () => void;
  onAdded?: () => void;
}

export const AddReservedModal: React.FC<AddReservedModalProps> = ({
  budgetId,
  onClose,
  onAdded
}) => {
  const [name, setName] = useState('');
  const [amountRupees, setAmountRupees] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const paise = rupeesToPaise(amountRupees);
    if (paise <= 0) {
      setErrorMsg('Please enter a valid amount');
      return;
    }

    if (!name.trim()) {
      setErrorMsg('Please enter a name for the commitment');
      return;
    }

    setIsSubmitting(true);
    try {
      await addReservedExpense(budgetId, name.trim(), paise);
      if (onAdded) onAdded();
      onClose();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to add reserved commitment');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="pg-modal-overlay">
      <div className="pg-modal-card pg-modal-sm">
        <div className="pg-modal-header">
          <div className="pg-modal-title-group">
            <Lock size={18} className="pg-cyan-icon" />
            <h3>Add Reserved Commitment</h3>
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
            <label>Commitment Name</label>
            <input
              type="text"
              placeholder="e.g. WiFi Bill, Gym Membership"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus
              required
            />
          </div>

          <div className="pg-form-group">
            <label>Reserved Amount</label>
            <div className="pg-input-with-prefix">
              <IndianRupee size={18} className="pg-input-prefix" />
              <input
                type="number"
                step="any"
                min="1"
                placeholder="500"
                value={amountRupees}
                onChange={(e) => setAmountRupees(e.target.value)}
                required
              />
            </div>
            <p className="pg-field-tip">Set aside from daily guideline calculations</p>
          </div>

          <div className="pg-modal-actions">
            <button type="button" className="pg-btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="pg-btn-primary" disabled={isSubmitting}>
              {isSubmitting ? 'Reserving...' : 'Reserve Funds'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
