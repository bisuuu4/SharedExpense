import React, { useState, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/database';
import {
  completeBudget,
  deleteBudget,
  deleteBudgetExpense,
  deleteReservedExpense,
  deleteTopUp,
  toggleReservedExpensePaid
} from '../../db/budgetRepository';
import { calculateBudgetSnapshot, startOfDay } from '../../domain/pocketGuardEngine';
import { formatINR } from '../../domain/currencyUtils';
import {
  Shield,
  Plus,
  ArrowUpRight,
  TrendingDown,
  TrendingUp,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Lock,
  Check,
  Trash2,
  Utensils,
  Coffee,
  ShoppingBag,
  Bus,
  Home,
  Film,
  MoreHorizontal,
  Clock,
  ChevronDown,
  ChevronUp,
  X
} from 'lucide-react';
import { CreateBudgetModal } from './CreateBudgetModal';
import { TopUpModal } from './TopUpModal';
import { LogBudgetExpenseModal } from './LogBudgetExpenseModal';
import { AddReservedModal } from './AddReservedModal';
import { Category, BudgetExpense, BudgetTopUp, BudgetReservedExpense } from '../../types';
import './PocketGuardScreen.css';

const CATEGORY_ICONS: Record<Category, React.FC<{ size?: number; className?: string }>> = {
  [Category.FOOD]: Utensils,
  [Category.DRINKS]: Coffee,
  [Category.GROCERIES]: ShoppingBag,
  [Category.TRAVEL]: Bus,
  [Category.ROOM]: Home,
  [Category.ENTERTAINMENT]: Film,
  [Category.OTHER]: MoreHorizontal
};

export const PocketGuardScreen: React.FC = () => {
  // Reactive queries via Dexie useLiveQuery
  const allBudgets = useLiveQuery(() => db.budgets.orderBy('createdAt').reverse().toArray(), []);
  const activeBudget = useMemo(() => {
    if (allBudgets === undefined) return undefined; // still loading
    return allBudgets.find((b) => b.isActive) || null; // loaded: Budget or null
  }, [allBudgets]);

  const topUps = useLiveQuery<BudgetTopUp[]>(
    async () => {
      if (!activeBudget) return [];
      return db.budgetTopUps.where('budgetId').equals(activeBudget.id).reverse().sortBy('dateTimestamp');
    },
    [activeBudget?.id]
  );


  const reservedExpenses = useLiveQuery<BudgetReservedExpense[]>(
    async () => {
      if (!activeBudget) return [];
      return db.budgetReservedExpenses.where('budgetId').equals(activeBudget.id).toArray();
    },
    [activeBudget?.id]
  );

  const expenses = useLiveQuery<BudgetExpense[]>(
    async () => {
      if (!activeBudget) return [];
      return db.budgetExpenses.where('budgetId').equals(activeBudget.id).reverse().sortBy('dateTimestamp');
    },
    [activeBudget?.id]
  );

  // Modals state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showTopUpModal, setShowTopUpModal] = useState(false);
  const [showLogExpenseModal, setShowLogExpenseModal] = useState(false);
  const [showAddReservedModal, setShowAddReservedModal] = useState(false);
  const [showTopUpsList, setShowTopUpsList] = useState(false);
  const [showEndConfirm, setShowEndConfirm] = useState(false);


  // Derived snapshot calculation
  const snapshot = useMemo(() => {
    if (!activeBudget) return null;
    return calculateBudgetSnapshot(
      activeBudget,
      topUps || [],
      reservedExpenses || [],
      expenses || []
    );
  }, [activeBudget, topUps, reservedExpenses, expenses]);

  // Group expenses by relative date (Today, Yesterday, Date)
  const groupedExpenses = useMemo(() => {
    if (!expenses || expenses.length === 0) return [];

    const now = Date.now();
    const todayTimestamp = startOfDay(now);
    const yesterdayTimestamp = todayTimestamp - 86400000;

    const groups: Array<{ label: string; items: BudgetExpense[] }> = [];
    const map = new Map<string, BudgetExpense[]>();

    expenses.forEach((item) => {
      const itemDay = startOfDay(item.dateTimestamp);
      let groupKey: string;

      if (itemDay === todayTimestamp) {
        groupKey = 'Today';
      } else if (itemDay === yesterdayTimestamp) {
        groupKey = 'Yesterday';
      } else {
        groupKey = new Date(item.dateTimestamp).toLocaleDateString('en-IN', {
          month: 'short',
          day: 'numeric'
        });
      }

      if (!map.has(groupKey)) {
        map.set(groupKey, []);
      }
      map.get(groupKey)!.push(item);
    });

    map.forEach((items, label) => {
      groups.push({ label, items });
    });

    return groups;
  }, [expenses]);

  const handleDeleteBudget = async (id: string) => {
    await deleteBudget(id);
  };


  const handleToggleReserved = async (id: string, currentPaid: boolean) => {
    await toggleReservedExpensePaid(id, !currentPaid);
  };

  const handleDeleteReserved = async (id: string) => {
    await deleteReservedExpense(id);
  };

  const handleDeleteExpense = async (id: string) => {
    await deleteBudgetExpense(id);
  };

  const handleDeleteTopUp = async (id: string) => {
    await deleteTopUp(id);
  };

  // Format date range
  const formattedDateRange = useMemo(() => {
    if (!activeBudget) return '';
    const start = new Date(activeBudget.startDate).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' });
    const end = new Date(activeBudget.endDate).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' });
    return `${start} – ${end}`;
  }, [activeBudget]);

  // Loading state
  if (allBudgets === undefined) {
    return <div className="pg-loading">Loading PocketGuard...</div>;
  }


  // State A: No Active Budget
  if (!activeBudget || !snapshot) {
    const pastBudgets = (allBudgets || []).filter(b => !b.isActive);

    return (
      <div className="pocketguard-container">
        <div className="pg-empty-card">
          <div className="pg-empty-shield-icon">
            <Shield size={36} />
          </div>
          <h2>PocketGuard</h2>
          <p className="pg-empty-tagline">
            Smart allowance management built for hostelers and bachelors
          </p>
          <p className="pg-empty-desc">
            Know your true daily spending guideline. Lock in your room rent and fixed bills upfront,
            and PocketGuard tells you exactly how much you can safely spend every day.
          </p>
          <button
            className="pg-cta-btn"
            onClick={() => setShowCreateModal(true)}
          >
            <Plus size={18} />
            <span>Set Up PocketGuard</span>
          </button>
        </div>

        {pastBudgets.length > 0 && (
          <div className="pg-past-budgets-section">
            <h3 className="pg-section-title">Past Budgets</h3>
            <div className="pg-past-list">
              {pastBudgets.map(b => (
                <div key={b.id} className="pg-past-item">
                  <div>
                    <h4>{b.label}</h4>
                    <p className="pg-text-muted">
                      {new Date(b.startDate).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' })} – {new Date(b.endDate).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' })}
                    </p>
                  </div>
                  <div className="pg-past-right">
                    <span className="pg-past-amount">{formatINR(b.initialAmountPaise)}</span>
                    <button
                      className="pg-icon-del-btn"
                      onClick={() => handleDeleteBudget(b.id)}
                      title="Delete past budget"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {showCreateModal && (
          <CreateBudgetModal onClose={() => setShowCreateModal(false)} />
        )}
      </div>
    );
  }

  // Calculate percentage spent of spendable pool
  const spentPercent = snapshot.spendableAmountPaise > 0
    ? Math.min(100, Math.round((snapshot.totalSpentPaise / snapshot.spendableAmountPaise) * 100))
    : 100;

  return (
    <div className="pocketguard-container">
      {/* Header Bar */}
      <div className="pg-header-bar">
        <div>
          <div className="pg-title-row">
            <Shield size={22} className="pg-accent-icon" />
            <h2 className="pg-main-title">{snapshot.budget.label}</h2>
          </div>
          <p className="pg-header-sub">
            {formattedDateRange}
          </p>
        </div>

        <div className="pg-header-actions">
          <button
            className="pg-topup-btn"
            onClick={() => setShowTopUpModal(true)}
          >
            <ArrowUpRight size={16} />
            <span>Top-Up</span>
          </button>
          <button
            className="pg-complete-btn"
            onClick={() => setShowEndConfirm(true)}
            title="Mark this budget period as completed"
          >
            End Budget
          </button>
        </div>
      </div>

      {/* Main Remaining Spendable Card */}
      <div className="pg-card pg-hero-card">
        <div className="pg-hero-top">
          <div>
            <span className="pg-card-label">REMAINING SPENDABLE</span>
            <div className="pg-balance-value">
              {formatINR(snapshot.remainingSpendablePaise)}
            </div>
          </div>

          <div className={`pg-status-badge ${snapshot.status.toLowerCase()}`}>
            {snapshot.status === 'ON_TRACK' && <CheckCircle2 size={15} />}
            {snapshot.status === 'CAUTION' && <AlertTriangle size={15} />}
            {snapshot.status === 'CRITICAL' && <AlertCircle size={15} />}
            <span>{snapshot.status.replace('_', ' ')}</span>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="pg-progress-container">
          <div className="pg-progress-bar">
            <div
              className={`pg-progress-fill ${snapshot.status.toLowerCase()}`}
              style={{ width: `${spentPercent}%` }}
            />
          </div>
          <div className="pg-progress-labels">
            <span>Spent: {formatINR(snapshot.totalSpentPaise)} ({spentPercent}%)</span>
            <span>Spendable Pool: {formatINR(snapshot.spendableAmountPaise)}</span>
          </div>
        </div>

        {/* Metric Pills */}
        <div className="pg-metrics-grid">
          <div className="pg-metric-box">
            <span className="pg-metric-lbl">Daily Guideline</span>
            <span className="pg-metric-val">{formatINR(snapshot.currentDailyGuidePaise)}/day</span>
          </div>
          <div className="pg-metric-box">
            <span className="pg-metric-lbl">Days Left</span>
            <span className="pg-metric-val">{snapshot.remainingDays} of {snapshot.totalDays}</span>
          </div>
          <div className="pg-metric-box">
            <span className="pg-metric-lbl">Total Allowance</span>
            <span className="pg-metric-val">{formatINR(snapshot.totalAllowancePaise)}</span>
          </div>
        </div>
      </div>

      {/* Secondary Cards Grid */}
      <div className="pg-two-col-grid">
        {/* Today's Snapshot */}
        <div className="pg-card">
          <div className="pg-card-header">
            <span className="pg-card-label">TODAY'S SNAPSHOT</span>
            <Clock size={16} className="pg-text-muted" />
          </div>

          <div className="pg-snapshot-body">
            <div className="pg-snapshot-row">
              <span className="pg-text-secondary">Spent today:</span>
              <span className="pg-snapshot-num">{formatINR(snapshot.todaySpentPaise)}</span>
            </div>
            <div className="pg-snapshot-row">
              <span className="pg-text-secondary">Daily guideline:</span>
              <span className="pg-snapshot-num">{formatINR(snapshot.currentDailyGuidePaise)}</span>
            </div>

            <div className="pg-snapshot-verdict">
              {snapshot.todaySpentPaise <= snapshot.currentDailyGuidePaise ? (
                <div className="pg-verdict-pill success">
                  <CheckCircle2 size={14} />
                  <span>
                    Under limit by {formatINR(snapshot.currentDailyGuidePaise - snapshot.todaySpentPaise)}
                  </span>
                </div>
              ) : (
                <div className="pg-verdict-pill warning">
                  <AlertTriangle size={14} />
                  <span>
                    Over limit by {formatINR(snapshot.todaySpentPaise - snapshot.currentDailyGuidePaise)}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Spending Pace & Forecast */}
        <div className="pg-card">
          <div className="pg-card-header">
            <span className="pg-card-label">SPENDING PACE & FORECAST</span>
            {snapshot.paceDeltaPaise <= 0 ? (
              <TrendingDown size={16} className="pg-neon-green" />
            ) : (
              <TrendingUp size={16} className="pg-neon-orange" />
            )}
          </div>

          <div className="pg-snapshot-body">
            <div className="pg-snapshot-row">
              <span className="pg-text-secondary">Expected by now:</span>
              <span className="pg-snapshot-num">{formatINR(snapshot.expectedSpentPaise)}</span>
            </div>
            <div className="pg-snapshot-row">
              <span className="pg-text-secondary">Actually spent:</span>
              <span className="pg-snapshot-num">{formatINR(snapshot.totalSpentPaise)}</span>
            </div>

            <div className="pg-forecast-box">
              {snapshot.paceDeltaPaise <= 0 ? (
                <div className="pg-pace-pill success">
                  <CheckCircle2 size={13} />
                  <span>{formatINR(Math.abs(snapshot.paceDeltaPaise))} under pace</span>
                </div>
              ) : (
                <div className="pg-pace-pill alert">
                  <AlertCircle size={13} />
                  <span>{formatINR(snapshot.paceDeltaPaise)} over expected pace</span>
                </div>
              )}

              <p className="pg-forecast-text">
                {snapshot.projectedDifferencePaise >= 0 ? (
                  <>At this pace, projected total is <strong>{formatINR(snapshot.projectedTotalPaise)}</strong>. You will save ~<strong>{formatINR(snapshot.projectedDifferencePaise)}</strong>.</>
                ) : (
                  <>At this pace, projected total is <strong>{formatINR(snapshot.projectedTotalPaise)}</strong>. Warning: projected deficit of ~<strong>{formatINR(Math.abs(snapshot.projectedDifferencePaise))}</strong>.</>
                )}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Reserved Commitments (Fixed Bills) */}
      <div className="pg-card">
        <div className="pg-card-header">
          <div>
            <div className="pg-flex-center-gap">
              <Lock size={16} className="pg-accent-icon" />
              <span className="pg-card-label">RESERVED COMMITMENTS</span>
            </div>
            <p className="pg-card-sub">
              Pre-allocated fixed bills ({formatINR(snapshot.totalReservedPaise)}) — does not eat into your daily guide
            </p>
          </div>
          <button
            className="pg-subtle-add-btn"
            onClick={() => setShowAddReservedModal(true)}
          >
            <Plus size={14} /> Add Bill
          </button>
        </div>

        {snapshot.reservedExpenses.length === 0 ? (
          <div className="pg-empty-items">No reserved commitments added.</div>
        ) : (
          <div className="pg-reserved-list">
            {snapshot.reservedExpenses.map((item) => (
              <div key={item.id} className={`pg-reserved-item ${item.isPaid ? 'paid' : ''}`}>
                <div className="pg-res-left">
                  <button
                    className={`pg-check-box ${item.isPaid ? 'checked' : ''}`}
                    onClick={() => handleToggleReserved(item.id, item.isPaid)}
                    title={item.isPaid ? 'Mark as Unpaid' : 'Mark as Paid'}
                  >
                    {item.isPaid && <Check size={14} />}
                  </button>
                  <div>
                    <span className="pg-res-title">{item.name}</span>
                    <span className="pg-res-status-tag">
                      {item.isPaid ? 'Paid' : 'Unpaid'}
                    </span>
                  </div>
                </div>

                <div className="pg-res-right">
                  <span className="pg-res-amt">{formatINR(item.amountPaise)}</span>
                  <button
                    className="pg-icon-del-btn"
                    onClick={() => handleDeleteReserved(item.id)}
                    title="Remove commitment"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Top-Ups Accordion / List */}
      {snapshot.topUps.length > 0 && (
        <div className="pg-card">
          <div
            className="pg-card-header pg-clickable"
            onClick={() => setShowTopUpsList(!showTopUpsList)}
          >
            <div className="pg-flex-center-gap">
              <ArrowUpRight size={16} className="pg-neon-green" />
              <span className="pg-card-label">
                TOP-UP FUNDS (+{formatINR(snapshot.totalTopUpsPaise)})
              </span>
            </div>
            {showTopUpsList ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </div>

          {showTopUpsList && (
            <div className="pg-topup-list">
              {snapshot.topUps.map((topUp) => (
                <div key={topUp.id} className="pg-topup-item">
                  <div>
                    <span className="pg-topup-label">{topUp.label}</span>
                    <span className="pg-topup-date">
                      {new Date(topUp.dateTimestamp).toLocaleDateString('en-IN', {
                        month: 'short',
                        day: 'numeric'
                      })}
                    </span>
                  </div>
                  <div className="pg-flex-center-gap">
                    <span className="pg-topup-amt">+{formatINR(topUp.amountPaise)}</span>
                    <button
                      className="pg-icon-del-btn"
                      onClick={() => handleDeleteTopUp(topUp.id)}
                      title="Remove top-up"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Personal Expenses Log */}
      <div className="pg-card">
        <div className="pg-card-header">
          <div>
            <span className="pg-card-label">EXPENSE LOG</span>
            <p className="pg-card-sub">Daily out-of-pocket spending</p>
          </div>
          <button
            className="pg-primary-action-btn"
            onClick={() => setShowLogExpenseModal(true)}
          >
            <Plus size={16} />
            <span>Log Expense</span>
          </button>
        </div>

        {groupedExpenses.length === 0 ? (
          <div className="pg-empty-items">
            No personal expenses logged yet. Tap "+ Log Expense" whenever you spend from your pocket!
          </div>
        ) : (
          <div className="pg-expense-groups">
            {groupedExpenses.map((group) => (
              <div key={group.label} className="pg-expense-group">
                <div className="pg-group-header">
                  <span>{group.label}</span>
                  <span className="pg-group-sum">
                    {formatINR(group.items.reduce((acc, i) => acc + i.amountPaise, 0))}
                  </span>
                </div>

                <div className="pg-group-list">
                  {group.items.map((item) => {
                    const IconComponent = CATEGORY_ICONS[item.category] || MoreHorizontal;
                    return (
                      <div key={item.id} className="pg-expense-item">
                        <div className="pg-exp-left">
                          <div className="pg-exp-cat-badge">
                            <IconComponent size={16} />
                          </div>
                          <div>
                            <span className="pg-exp-desc">{item.description}</span>
                            <span className="pg-exp-cat-name">{item.category}</span>
                          </div>
                        </div>

                        <div className="pg-exp-right">
                          <span className="pg-exp-amt">-{formatINR(item.amountPaise)}</span>
                          <button
                            className="pg-icon-del-btn"
                            onClick={() => handleDeleteExpense(item.id)}
                            title="Delete expense"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Modals */}
      {showCreateModal && (
        <CreateBudgetModal onClose={() => setShowCreateModal(false)} />
      )}

      {showTopUpModal && (
        <TopUpModal
          budgetId={snapshot.budget.id}
          onClose={() => setShowTopUpModal(false)}
        />
      )}

      {showLogExpenseModal && (
        <LogBudgetExpenseModal
          budgetId={snapshot.budget.id}
          onClose={() => setShowLogExpenseModal(false)}
        />
      )}

      {showAddReservedModal && (
        <AddReservedModal
          budgetId={snapshot.budget.id}
          onClose={() => setShowAddReservedModal(false)}
        />
      )}

      {showEndConfirm && (
        <div className="pg-modal-overlay">
          <div className="pg-modal-card pg-modal-sm">
            <div className="pg-modal-header">
              <div className="pg-modal-title-group">
                <AlertCircle size={20} className="pg-neon-orange" />
                <h3>End Budget Period</h3>
              </div>
              <button className="pg-close-btn" onClick={() => setShowEndConfirm(false)}>
                <X size={18} />
              </button>
            </div>
            <div className="pg-modal-form">
              <p className="pg-field-tip" style={{ fontSize: '0.9rem', lineHeight: '1.5' }}>
                Are you sure you want to complete <strong>{snapshot.budget.label}</strong>? You can review it in Past Budgets or start a new budget immediately.
              </p>
              <div className="pg-modal-actions">
                <button type="button" className="pg-btn-secondary" onClick={() => setShowEndConfirm(false)}>
                  Keep Active
                </button>
                <button
                  type="button"
                  className="pg-btn-danger"
                  onClick={async () => {
                    await completeBudget(snapshot.budget.id);
                    setShowEndConfirm(false);
                  }}
                >
                  End Budget
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
