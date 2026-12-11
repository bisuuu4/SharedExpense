export const ME_ID = 'ME';

export enum BalanceStatus {
  YOU_OWE = 'YOU_OWE',
  OWES_YOU = 'OWES_YOU',
  SETTLED = 'SETTLED'
}

export enum TransactionType {
  EXPENSE = 'EXPENSE',
  SETTLEMENT = 'SETTLEMENT',
  BALANCE_ANCHOR = 'BALANCE_ANCHOR'
}

export enum Category {
  FOOD = 'FOOD',
  DRINKS = 'DRINKS',
  GROCERIES = 'GROCERIES',
  TRAVEL = 'TRAVEL',
  ROOM = 'ROOM',
  ENTERTAINMENT = 'ENTERTAINMENT',
  OTHER = 'OTHER'
}

export interface Person {
  id: string;
  name: string;
  nickname?: string | null;
  colorHex: string;
  upiId?: string | null;
  phoneNumber?: string | null;
  isArchived: boolean;
  createdAt: number;
}

export interface Transaction {
  id: string;
  payerId: string;
  receiverId: string;
  amountPaise: number;
  description: string;
  category: Category;
  dateTimestamp: number;
  type: TransactionType;
  createdAt: number;
  groupId?: string | null;
  clearedForPersonIds?: string[];
  isSystemAnchor?: boolean;
  personId?: string;
}

export interface SplitGroup {
  id: string;
  payerId: string;
  totalAmountPaise: number;
  description: string;
  categoryName: string;
  dateTimestamp: number;
  createdAt: number;
  clearedForPersonIds?: string[];
}

export interface SplitParticipant {
  id: string;
  groupId: string;
  personId: string;
  totalSharePaise: number;
}

export interface SplitLineItem {
  id: string;
  groupId: string;
  personId: string;
  name: string;
  amountPaise: number;
}

export interface SplitGroupWithDetails {
  group: SplitGroup;
  participants: SplitParticipant[];
  lineItems: SplitLineItem[];
}

export interface RoommateBalance {
  roommate: Person;
  netAmountPaise: number; // Positive = You owe them, Negative = They owe you, Zero = Settled
  status: BalanceStatus;
  absAmountPaise: number;
}

export interface GlobalBalanceSummary {
  totalToPayPaise: number;
  totalToReceivePaise: number;
  netBalancePaise: number; // totalToReceive - totalToPay
  roommateBalances: RoommateBalance[];
}

export interface UserProfile {
  name: string;
  colorHex?: string;
  upiId?: string;
}

export interface BackupDto {
  backupVersion: number;
  appVersion: string;
  exportedAt: string;
  profile: UserProfile;
  people: Person[];
  transactions: Transaction[];
  splitGroups: SplitGroup[];
  splitParticipants: SplitParticipant[];
  splitLineItems: SplitLineItem[];
}

export interface ExpensePayload {
  payerId: string;
  beneficiaryIds: string[];
  totalAmountPaise: number;
  description: string;
  category: Category;
  dateTimestamp: number;
  splitType?: 'EQUAL' | 'CUSTOM';
  splitAmounts?: Record<string, number>;
  lineItemsMap?: Record<string, Array<{ name: string; amountPaise: number }>>;
}

export interface EditExpenseData {
  expenseId: string;
  payerId: string;
  beneficiaryIds: string[];
  totalAmountPaise: number;
  description: string;
  category: Category;
  dateTimestamp: number;
  splitType?: 'EQUAL' | 'CUSTOM';
  lineItemsMap?: Record<string, Array<{ id?: string; name: string; amountPaise: number }>>;
}

export interface FavoriteItem {
  id: string;
  name: string;
  defaultAmountPaise: number;
  category: Category;
  defaultSplitType?: 'EQUAL' | 'CUSTOM';
  createdAt: number;
}

// PocketGuard Types
export interface Budget {
  id: string;
  label: string;
  initialAmountPaise: number;
  startDate: number;
  endDate: number;
  source?: string;
  isActive: boolean;
  createdAt: number;
}

export interface BudgetTopUp {
  id: string;
  budgetId: string;
  amountPaise: number;
  label: string;
  dateTimestamp: number;
  createdAt: number;
}

export interface BudgetReservedExpense {
  id: string;
  budgetId: string;
  name: string;
  amountPaise: number;
  isPaid: boolean;
  paidAt: number | null;
  createdAt: number;
}

export interface BudgetExpense {
  id: string;
  budgetId: string;
  amountPaise: number;
  description: string;
  category: Category;
  dateTimestamp: number;
  createdAt: number;
}

export type BudgetStatus = 'ON_TRACK' | 'CAUTION' | 'CRITICAL';

export interface BudgetSnapshot {
  budget: Budget;
  topUps: BudgetTopUp[];
  reservedExpenses: BudgetReservedExpense[];
  expenses: BudgetExpense[];

  // Totals
  totalAllowancePaise: number;     // initial + sum(topUps)
  totalTopUpsPaise: number;
  totalReservedPaise: number;      // sum of reserved expenses
  spendableAmountPaise: number;    // totalAllowance - totalReserved
  totalSpentPaise: number;         // sum of expenses
  remainingSpendablePaise: number; // spendableAmount - totalSpent

  // Today's stats
  todaySpentPaise: number;

  // Time calculations
  totalDays: number;
  elapsedDays: number;
  remainingDays: number;

  // Daily guidelines
  originalDailyGuidePaise: number; // spendable ÷ totalDays
  currentDailyGuidePaise: number;  // remaining ÷ Math.max(1, remainingDays)

  // Pace analysis
  expectedSpentPaise: number;      // originalDaily * elapsedDays
  paceDeltaPaise: number;          // actual - expected (negative = under pace, positive = over pace)
  paceRatio: number;               // actual / expected
  status: BudgetStatus;

  // Projection
  projectedTotalPaise: number;
  projectedDifferencePaise: number; // spendable - projected (positive = projected savings, negative = projected deficit)

  // Reserved breakdowns
  reservedPaidPaise: number;
  reservedUnpaidPaise: number;
}



