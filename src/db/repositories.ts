import { db, ensureDefaultUser } from './database';
import {
  Person,
  Transaction,
  SplitGroup,
  SplitParticipant,
  SplitLineItem,
  SplitGroupWithDetails,
  Category,
  TransactionType,
  ME_ID,
  UserProfile,
  BackupDto
} from '../types';

export async function getUserProfile(): Promise<UserProfile> {
  await ensureDefaultUser();
  const me = await db.people.get(ME_ID);
  return {
    name: me?.nickname || me?.name || 'Bisu',
    colorHex: me?.colorHex || '#00F0FF',
    upiId: me?.upiId || undefined
  };
}

export async function updateUserProfile(name: string, upiId?: string, colorHex?: string): Promise<void> {
  await ensureDefaultUser();
  await db.people.update(ME_ID, {
    nickname: name.trim(),
    name: name.trim(),
    upiId: upiId?.trim() || null,
    ...(colorHex ? { colorHex } : {})
  });
}

export async function getAllPeople(): Promise<Person[]> {
  await ensureDefaultUser();
  return db.people.toArray();
}

export async function getActiveRoommates(): Promise<Person[]> {
  await ensureDefaultUser();
  const all = await db.people.toArray();
  return all.filter((p) => p.id !== ME_ID && !p.isArchived);
}

export async function addPerson(name: string, nickname?: string, colorHex?: string, upiId?: string): Promise<Person> {
  const newPerson: Person = {
    id: 'person_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
    name: name.trim(),
    nickname: nickname?.trim() || null,
    colorHex: colorHex || getRandomNeonColor(),
    upiId: upiId?.trim() || null,
    isArchived: false,
    createdAt: Date.now()
  };
  await db.people.add(newPerson);
  return newPerson;
}

export async function updatePerson(person: Person): Promise<void> {
  await db.people.put(person);
}

export async function archivePerson(personId: string, archive = true): Promise<void> {
  if (personId === ME_ID) return;
  await db.people.update(personId, { isArchived: archive });
}

export async function addTransaction(
  payerId: string,
  receiverId: string,
  amountPaise: number,
  description: string,
  category: Category,
  dateTimestamp: number,
  type: TransactionType = TransactionType.EXPENSE
): Promise<Transaction> {
  if (payerId === receiverId) {
    throw new Error('Payer and receiver cannot be the same person.');
  }
  if (amountPaise <= 0) {
    throw new Error('Amount must be greater than zero.');
  }

  const tx: Transaction = {
    id: 'tx_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
    payerId,
    receiverId,
    amountPaise,
    description: description.trim(),
    category,
    dateTimestamp,
    type,
    createdAt: Date.now()
  };

  await db.transactions.add(tx);
  return tx;
}

export async function addSplitTransactionsWithDetails(
  payerId: string,
  receiverIds: string[],
  splitAmounts: Record<string, number>,
  lineItemsMap: Record<string, Array<{ name: string; amountPaise: number }>>,
  totalPaise: number,
  description: string,
  category: Category,
  dateTimestamp: number
): Promise<Transaction[]> {
  const allocatedTotal = Object.values(splitAmounts).reduce((a, b) => a + b, 0);
  if (allocatedTotal !== totalPaise) {
    throw new Error(`Split total (${allocatedTotal}) does not match bill total (${totalPaise}).`);
  }

  const groupId = 'split_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5);
  const now = Date.now();

  const group: SplitGroup = {
    id: groupId,
    payerId,
    totalAmountPaise: totalPaise,
    description: description.trim(),
    categoryName: category,
    dateTimestamp,
    createdAt: now
  };

  const participants: SplitParticipant[] = Object.entries(splitAmounts).map(([personId, totalSharePaise]) => ({
    id: 'sp_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
    groupId,
    personId,
    totalSharePaise
  }));

  const lineItems: SplitLineItem[] = [];
  Object.entries(lineItemsMap).forEach(([personId, items]) => {
    items.forEach((item) => {
      if (item.name.trim() && item.amountPaise > 0) {
        lineItems.push({
          id: 'li_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
          groupId,
          personId,
          name: item.name.trim(),
          amountPaise: item.amountPaise
        });
      }
    });
  });

  await db.transaction('rw', [db.splitGroups, db.splitParticipants, db.splitLineItems, db.transactions], async () => {
    await db.splitGroups.add(group);
    await db.splitParticipants.bulkAdd(participants);
    if (lineItems.length > 0) {
      await db.splitLineItems.bulkAdd(lineItems);
    }

    const txs: Transaction[] = [];

    if (payerId === ME_ID) {
      // ME paid for others. Create debt transactions for receivers (excluding ME)
      for (const rId of receiverIds) {
        if (rId === ME_ID) continue;
        const share = splitAmounts[rId] || 0;
        if (share <= 0) continue;

        txs.push({
          id: 'tx_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
          payerId: ME_ID,
          receiverId: rId,
          amountPaise: share,
          description: description.trim(),
          category,
          dateTimestamp,
          type: TransactionType.EXPENSE,
          createdAt: now,
          groupId
        });
      }
    } else {
      // Someone else paid. If ME is a participant, create single debt transaction from ME to payer
      const myShare = splitAmounts[ME_ID] || 0;
      if (myShare > 0) {
        txs.push({
          id: 'tx_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
          payerId,
          receiverId: ME_ID,
          amountPaise: myShare,
          description: description.trim(),
          category,
          dateTimestamp,
          type: TransactionType.EXPENSE,
          createdAt: now,
          groupId
        });
      }
    }

    if (txs.length > 0) {
      await db.transactions.bulkAdd(txs);
    }
  });

  return db.transactions.where('groupId').equals(groupId).toArray();
}

export async function getSplitGroupWithDetails(groupId: string): Promise<SplitGroupWithDetails | null> {
  const group = await db.splitGroups.get(groupId);
  if (!group) return null;

  const participants = await db.splitParticipants.where('groupId').equals(groupId).toArray();
  const lineItems = await db.splitLineItems.where('groupId').equals(groupId).toArray();

  return {
    group,
    participants,
    lineItems
  };
}

export async function deleteTransaction(txId: string): Promise<void> {
  const tx = await db.transactions.get(txId);
  if (!tx) return;

  if (tx.groupId) {
    const groupId = tx.groupId;
    await db.transaction('rw', [db.transactions, db.splitGroups, db.splitParticipants, db.splitLineItems], async () => {
      await db.transactions.where('groupId').equals(groupId).delete();
      await db.splitGroups.delete(groupId);
      await db.splitParticipants.where('groupId').equals(groupId).delete();
      await db.splitLineItems.where('groupId').equals(groupId).delete();
    });
  } else {
    await db.transactions.delete(txId);
  }
}

export async function exportBackup(): Promise<BackupDto> {
  await ensureDefaultUser();
  const profile = await getUserProfile();
  const people = await db.people.toArray();
  const transactions = await db.transactions.toArray();
  const splitGroups = await db.splitGroups.toArray();
  const splitParticipants = await db.splitParticipants.toArray();
  const splitLineItems = await db.splitLineItems.toArray();

  return {
    backupVersion: 1,
    appVersion: '2.0.0',
    exportedAt: new Date().toISOString(),
    profile,
    people,
    transactions,
    splitGroups,
    splitParticipants,
    splitLineItems
  };
}

export async function importBackup(backupJsonStr: string): Promise<void> {
  let dto: BackupDto;
  try {
    dto = JSON.parse(backupJsonStr);
  } catch (e) {
    throw new Error('Invalid JSON backup file.');
  }

  if (!dto.backupVersion || !Array.isArray(dto.people) || !Array.isArray(dto.transactions)) {
    throw new Error('Backup format invalid or corrupted.');
  }

  // Safety backup before wipe
  const currentBackup = await exportBackup();

  try {
    await db.transaction('rw', [db.people, db.transactions, db.splitGroups, db.splitParticipants, db.splitLineItems], async () => {
      await db.people.clear();
      await db.transactions.clear();
      await db.splitGroups.clear();
      await db.splitParticipants.clear();
      await db.splitLineItems.clear();

      await db.people.bulkAdd(dto.people);
      if (dto.transactions.length > 0) await db.transactions.bulkAdd(dto.transactions);
      if (dto.splitGroups && dto.splitGroups.length > 0) await db.splitGroups.bulkAdd(dto.splitGroups);
      if (dto.splitParticipants && dto.splitParticipants.length > 0) await db.splitParticipants.bulkAdd(dto.splitParticipants);
      if (dto.splitLineItems && dto.splitLineItems.length > 0) await db.splitLineItems.bulkAdd(dto.splitLineItems);
    });

    if (dto.profile?.name) {
      await updateUserProfile(dto.profile.name, dto.profile.upiId, dto.profile.colorHex);
    }
  } catch (err) {
    // Rollback using safety backup
    await db.people.clear();
    await db.transactions.clear();
    await db.splitGroups.clear();
    await db.splitParticipants.clear();
    await db.splitLineItems.clear();

    await db.people.bulkAdd(currentBackup.people);
    await db.transactions.bulkAdd(currentBackup.transactions);
    await db.splitGroups.bulkAdd(currentBackup.splitGroups);
    await db.splitParticipants.bulkAdd(currentBackup.splitParticipants);
    await db.splitLineItems.bulkAdd(currentBackup.splitLineItems);

    throw new Error(`Import failed, state rolled back: ${(err as Error).message}`);
  }
}

export async function clearAllData(): Promise<void> {
  await db.transaction('rw', [db.people, db.transactions, db.splitGroups, db.splitParticipants, db.splitLineItems, db.settings], async () => {
    await db.people.clear();
    await db.transactions.clear();
    await db.splitGroups.clear();
    await db.splitParticipants.clear();
    await db.splitLineItems.clear();
    await db.settings.put({ key: 'has_seeded', value: true });
  });
  await ensureDefaultUser();
}

function getRandomNeonColor(): string {
  const colors = ['#00F0FF', '#00FF66', '#FF007F', '#FFE600', '#9D00FF', '#FF6B00'];
  return colors[Math.floor(Math.random() * colors.length)];
}
