import React, { useState } from 'react';
import { X, Plus, Trash2, Calendar, IndianRupee, Shield, AlertCircle } from 'lucide-react';
import { createBudget } from '../../db/budgetRepository';
import { rupeesToPaise } from '../../domain/currencyUtils';
import './PocketGuardModals.css';

interface CreateBudgetModalProps {
  onClose: () => void;
  onCreated?: () => void;
}

function formatLocalDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const CreateBudgetModal: React.FC<CreateBudgetModalProps> = ({ onClose, onCreated }) => {
  const now = new Date();
  const isNearMonthEnd = now.getDate() >= 28;
  const targetMonthDate = isNearMonthEnd
    ? new Date(now.getFullYear(), now.getMonth() + 1, 1)
    : now;

  const targetYear = targetMonthDate.getFullYear();
  const targetMonth = targetMonthDate.getMonth();
  const monthName = targetMonthDate.toLocaleString('en-US', { month: 'long' });

  // Default start date = 1st of target month
  const defaultStartDate = formatLocalDate(new Date(targetYear, targetMonth, 1));
  // Default end date = last day of target month
  const defaultEndDate = formatLocalDate(new Date(targetYear, targetMonth + 1, 0));

  const [label, setLabel] = useState(`${monthName} Allowance`);
  const [amountRupees, setAmountRupees] = useState('');
  const [startDateStr, setStartDateStr] = useState(defaultStartDate);
  const [endDateStr, setEndDateStr] = useState(defaultEndDate);

  const [reservedList, setReservedList] = useState<Array<{ id: string; name: string; amountRupees: string }>>([
    { id: '1', name: 'Room Rent', amountRupees: '' }
  ]);

  const [errorMsg, setErrorMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleAddReservedRow = () => {
    setReservedList(prev => [
      ...prev,
      { id: Date.now().toString(), name: '', amountRupees: '' }
    ]);
  };

  const handleRemoveReservedRow = (id: string) => {
    setReservedList(prev => prev.filter(item => item.id !== id));
  };

  const handleUpdateReservedRow = (id: string, field: 'name' | 'amountRupees', val: string) => {
    setReservedList(prev => prev.map(item => item.id === id ? { ...item, [field]: val } : item));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const totalPaise = rupeesToPaise(amountRupees);
    if (totalPaise <= 0) {
      setErrorMsg('Please enter a valid allowance amount');
      return;
    }

    if (!startDateStr || !endDateStr) {
      setErrorMsg('Please select start and end dates');
      return;
    }

    const startTimestamp = new Date(`${startDateStr}T00:00:00`).getTime();
    const endTimestamp = new Date(`${endDateStr}T23:59:59`).getTime();

    if (endTimestamp <= startTimestamp) {
      setErrorMsg('End date must be after start date');
      return;
    }

    // Process reserved expenses
    const validReserved = reservedList
      .filter(r => r.name.trim() && rupeesToPaise(r.amountRupees) > 0)
      .map(r => ({
        name: r.name.trim(),
        amountPaise: rupeesToPaise(r.amountRupees)
      }));

    const totalReservedPaise = validReserved.reduce((acc, r) => acc + r.amountPaise, 0);
    if (totalReservedPaise >= totalPaise) {
      setErrorMsg('Reserved expenses cannot exceed or equal total allowance');
      return;
    }

    setIsSubmitting(true);
    try {
      await createBudget({
        label: label.trim() || `${monthName} Allowance`,
        initialAmountPaise: totalPaise,
        startDate: startTimestamp,
        endDate: endTimestamp,
        reservedExpenses: validReserved
      });
      if (onCreated) onCreated();
      onClose();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to create budget');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="pg-modal-overlay">
      <div className="pg-modal-card">
        <div className="pg-modal-header">
          <div className="pg-modal-title-group">
            <Shield size={20} className="pg-cyan-icon" />
            <h3>Set Up PocketGuard</h3>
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
            <label>Allowance Budget Amount</label>
            <div className="pg-input-with-prefix">
              <IndianRupee size={18} className="pg-input-prefix" />
              <input
                type="number"
                step="any"
                min="1"
                placeholder="10000"
                value={amountRupees}
                onChange={(e) => setAmountRupees(e.target.value)}
                autoFocus
                required
              />
            </div>
            <p className="pg-field-tip">Total money received for this period</p>
          </div>

          <div className="pg-form-group">
            <label>Budget Label</label>
            <input
              type="text"
              placeholder="e.g. October Allowance"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
            />
          </div>


          <div className="pg-form-row">
            <div className="pg-form-group">
              <label>Start Date</label>
              <div className="pg-input-with-prefix">
                <Calendar size={16} className="pg-input-prefix" />
                <input
                  type="date"
                  value={startDateStr}
                  onChange={(e) => setStartDateStr(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="pg-form-group">
              <label>End Date</label>
              <div className="pg-input-with-prefix">
                <Calendar size={16} className="pg-input-prefix" />
                <input
                  type="date"
                  value={endDateStr}
                  onChange={(e) => setEndDateStr(e.target.value)}
                  required
                />
              </div>
            </div>
          </div>

          <div className="pg-reserved-section">
            <div className="pg-reserved-header">
              <div>
                <label className="pg-section-label">Reserved Expenses (Fixed Bills)</label>
                <p className="pg-field-tip">Rent, electricity, bills set aside upfront</p>
              </div>
              <button
                type="button"
                className="pg-subtle-btn"
                onClick={handleAddReservedRow}
              >
                <Plus size={14} /> Add Row
              </button>
            </div>

            <div className="pg-reserved-rows">
              {reservedList.map((row) => (
                <div key={row.id} className="pg-reserved-row">
                  <input
                    type="text"
                    placeholder="e.g. Room Rent"
                    value={row.name}
                    onChange={(e) => handleUpdateReservedRow(row.id, 'name', e.target.value)}
                    className="pg-res-name-input"
                  />
                  <div className="pg-input-with-prefix pg-res-amount-input">
                    <IndianRupee size={14} className="pg-input-prefix" />
                    <input
                      type="number"
                      step="any"
                      min="0"
                      placeholder="3000"
                      value={row.amountRupees}
                      onChange={(e) => handleUpdateReservedRow(row.id, 'amountRupees', e.target.value)}
                    />
                  </div>
                  {reservedList.length > 1 && (
                    <button
                      type="button"
                      className="pg-row-del-btn"
                      onClick={() => handleRemoveReservedRow(row.id)}
                      aria-label="Remove"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="pg-modal-actions">
            <button type="button" className="pg-btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="pg-btn-primary" disabled={isSubmitting}>
              {isSubmitting ? 'Activating...' : 'Activate PocketGuard'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
