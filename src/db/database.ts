import Dexie, { Table } from 'dexie';
import {
  Person,
  Transaction,
  SplitGroup,
  SplitParticipant,
  SplitLineItem,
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

  constructor() {
    super('CozyLedgerDB');
    this.version(1).stores({
      people: 'id, name, isArchived, createdAt',
      transactions: 'id, payerId, receiverId, dateTimestamp, type, groupId',
      splitGroups: 'id, payerId, dateTimestamp',
      splitParticipants: 'id, groupId, personId',
      splitLineItems: 'id, groupId, personId',
      settings: 'key'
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
