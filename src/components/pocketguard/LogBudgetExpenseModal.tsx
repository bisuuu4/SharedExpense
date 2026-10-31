import React, { useState } from 'react';
import {
  X,
  IndianRupee,
  Calendar,
  AlertCircle,
  Utensils,
  Coffee,
  ShoppingBag,
  Bus,
  Home,
  Film,
  MoreHorizontal
} from 'lucide-react';
import { addBudgetExpense } from '../../db/budgetRepository';
import { rupeesToPaise } from '../../domain/currencyUtils';
import { Category } from '../../types';
import './PocketGuardModals.css';

interface LogBudgetExpenseModalProps {
  budgetId: string;
  onClose: () => void;
  onLogged?: () => void;
}

const CATEGORIES: Array<{ key: Category; label: string; icon: React.FC<{ size?: number; className?: string }> }> = [
  { key: Category.FOOD, label: 'Food', icon: Utensils },
  { key: Category.DRINKS, label: 'Drinks/Snacks', icon: Coffee },
  { key: Category.GROCERIES, label: 'Groceries', icon: ShoppingBag },
  { key: Category.TRAVEL, label: 'Travel', icon: Bus },
  { key: Category.ROOM, label: 'Room/Home', icon: Home },
  { key: Category.ENTERTAINMENT, label: 'Fun/Outing', icon: Film },
  { key: Category.OTHER, label: 'Other', icon: MoreHorizontal }
];

function formatLocalDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const LogBudgetExpenseModal: React.FC<LogBudgetExpenseModalProps> = ({
  budgetId,
  onClose,
  onLogged
}) => {
  const todayStr = formatLocalDate(new Date());

  const [amountRupees, setAmountRupees] = useState('');

  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<Category>(Category.FOOD);
  const [dateStr, setDateStr] = useState(todayStr);

  const [errorMsg, setErrorMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const paise = rupeesToPaise(amountRupees);
    if (paise <= 0) {
      setErrorMsg('Please enter a valid expense amount');
      return;
    }

    const timestamp = dateStr ? new Date(`${dateStr}T12:00:00`).getTime() : Date.now();

    setIsSubmitting(true);
    try {
      await addBudgetExpense(
        budgetId,
        paise,
        description.trim() || 'Personal Expense',
        category,
        timestamp
      );
      if (onLogged) onLogged();
      onClose();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to log expense');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="pg-modal-overlay">
      <div className="pg-modal-card pg-modal-sm">
        <div className="pg-modal-header">
          <div className="pg-modal-title-group">
            <h3>Log Expense</h3>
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
            <label>Amount Spent</label>
            <div className="pg-input-with-prefix">
              <IndianRupee size={18} className="pg-input-prefix" />
              <input
                type="number"
                step="any"
                min="1"
                placeholder="150"
                value={amountRupees}
                onChange={(e) => setAmountRupees(e.target.value)}
                autoFocus
                required
              />
            </div>
          </div>

          <div className="pg-form-group">
            <label>Description</label>
            <input
              type="text"
              placeholder="e.g. Lunch at canteen, Auto rickshaw"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
            />
          </div>

          <div className="pg-form-group">
            <label>Category</label>
            <div className="pg-category-grid">
              {CATEGORIES.map((cat) => {
                const IconComponent = cat.icon;
                const isSelected = category === cat.key;
                return (
                  <button
                    key={cat.key}
                    type="button"
                    className={`pg-cat-btn ${isSelected ? 'active' : ''}`}
                    onClick={() => setCategory(cat.key)}
                  >
                    <IconComponent size={15} />
                    <span>{cat.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pg-form-group">
            <label>Date</label>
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
              {isSubmitting ? 'Logging...' : 'Log Expense'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
