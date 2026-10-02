export const ME_ID = 'ME';

export enum BalanceStatus {
  YOU_OWE = 'YOU_OWE',
  OWES_YOU = 'OWES_YOU',
  SETTLED = 'SETTLED'
}

export enum TransactionType {
  EXPENSE = 'EXPENSE',
  SETTLEMENT = 'SETTLEMENT'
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
}

export interface SplitGroup {
  id: string;
  payerId: string;
  totalAmountPaise: number;
  description: string;
  categoryName: string;
  dateTimestamp: number;
  createdAt: number;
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

/* ==========================================================================
   CASHBOOK & PASSBOOK TYPES
   ========================================================================== */

export type AccountType = 'BANK' | 'CASH' | 'WALLET';

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  colorHex: string;
  initialBalancePaise: number;
  isDefaultPrimary: boolean;
  isArchived: boolean;
  createdAt: number;
}

export enum AccountTransactionType {
  EXPENSE_OUT = 'EXPENSE_OUT',
  INCOME_IN = 'INCOME_IN',
  SETTLEMENT_PAY = 'SETTLEMENT_PAY',
  TRANSFER_OUT = 'TRANSFER_OUT',
  TRANSFER_IN = 'TRANSFER_IN'
}

export interface AccountTransaction {
  id: string;
  accountId: string;
  toAccountId?: string | null;
  transferPairId?: string | null;
  amountPaise: number;
  type: AccountTransactionType;
  description: string;
  category: Category;
  dateTimestamp: number;
  relatedExpenseId?: string | null;
  relatedSettlementId?: string | null;
  createdAt: number;
}

export interface PassbookEntry extends AccountTransaction {
  runningBalancePaise: number;
  accountName?: string;
  accountColorHex?: string;
  accountType?: AccountType;
}



