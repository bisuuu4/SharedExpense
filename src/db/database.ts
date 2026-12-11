import Dexie, { Table } from 'dexie';
import {
  Person,
  Transaction,
  SplitGroup,
  SplitParticipant,
  SplitLineItem,
  FavoriteItem,
  Budget,
  BudgetTopUp,
  BudgetReservedExpense,
  BudgetExpense,
  ME_ID
} from '../types';

export interface SystemSetting {
  key: string;
  value: any;
}

export class CozyLedgerDatabase extends Dexie {
  people!: Table<Person, string>;
  transactions!: Table<Transaction, string>;
  splitGroups!: Table<SplitGroup, string>;
  splitParticipants!: Table<SplitParticipant, string>;
  splitLineItems!: Table<SplitLineItem, string>;
  settings!: Table<SystemSetting, string>;
  favoriteItems!: Table<FavoriteItem, string>;
  budgets!: Table<Budget, string>;
  budgetTopUps!: Table<BudgetTopUp, string>;
  budgetReservedExpenses!: Table<BudgetReservedExpense, string>;
  budgetExpenses!: Table<BudgetExpense, string>;

  constructor() {
    super('CozyLedgerDB');
    this.version(1).stores({
      people: 'id, name, isArchived, createdAt',
      transactions: 'id, payerId, receiverId, dateTimestamp, type, groupId',
      splitGroups: 'id, payerId, dateTimestamp',
      splitParticipants: 'id, groupId, personId',
      splitLineItems: 'id, groupId, personId',
      settings: 'key',
      favoriteItems: 'id, name, category, createdAt'
    });
    this.version(2).stores({
      people: 'id, name, isArchived, createdAt',
      transactions: 'id, payerId, receiverId, dateTimestamp, type, groupId',
      splitGroups: 'id, payerId, dateTimestamp',
      splitParticipants: 'id, groupId, personId',
      splitLineItems: 'id, groupId, personId',
      settings: 'key',
      favoriteItems: 'id, name, category, createdAt'
    });
    this.version(3).stores({
      people: 'id, name, isArchived, createdAt',
      transactions: 'id, payerId, receiverId, dateTimestamp, type, groupId',
      splitGroups: 'id, payerId, dateTimestamp',
      splitParticipants: 'id, groupId, personId',
      splitLineItems: 'id, groupId, personId',
      settings: 'key',
      favoriteItems: 'id, name, category, createdAt',
      budgets: 'id, isActive, startDate, endDate, createdAt',
      budgetTopUps: 'id, budgetId, dateTimestamp, createdAt',
      budgetReservedExpenses: 'id, budgetId, isPaid, createdAt',
      budgetExpenses: 'id, budgetId, dateTimestamp, category, createdAt'
    });
    this.version(4).stores({
      people: 'id, name, isArchived, createdAt',
      transactions: 'id, payerId, receiverId, dateTimestamp, type, groupId, personId',
      splitGroups: 'id, payerId, dateTimestamp',
      splitParticipants: 'id, groupId, personId',
      splitLineItems: 'id, groupId, personId',
      settings: 'key',
      favoriteItems: 'id, name, category, createdAt',
      budgets: 'id, isActive, startDate, endDate, createdAt',
      budgetTopUps: 'id, budgetId, dateTimestamp, createdAt',
      budgetReservedExpenses: 'id, budgetId, isPaid, createdAt',
      budgetExpenses: 'id, budgetId, dateTimestamp, category, createdAt'
    });
  }
}


export const db = new CozyLedgerDatabase();

// Ensure default user (ME) exists
export async function ensureDefaultUser(): Promise<void> {
  const me = await db.people.get(ME_ID);
  if (!me) {
    await db.people.put({
      id: ME_ID,
      name: 'ME',
      nickname: 'Bisu',
      colorHex: '#00F0FF',
      isArchived: false,
      createdAt: Date.now()
    });
  }
}
