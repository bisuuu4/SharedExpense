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
  BackupDto,
  ExpensePayload,
  FavoriteItem
} from '../types';
import { calculateEqualSplit } from '../domain/splitEngine';
import { calculateRoommateBalance } from '../domain/balanceEngine';
import { APP_CONFIG } from '../config/appConfig';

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

export async function addPerson(name: string, nickname?: string, colorHex?: string, upiId?: string, phoneNumber?: string): Promise<Person> {
  const newPerson: Person = {
    id: 'person_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
    name: name.trim(),
    nickname: nickname?.trim() || null,
    colorHex: colorHex || getRandomNeonColor(),
    upiId: upiId?.trim() || null,
    phoneNumber: phoneNumber?.trim() || null,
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

export async function deleteExpense(expenseId: string): Promise<void> {
  const tx = await db.transactions.get(expenseId);
  const group = await db.splitGroups.get(expenseId);

  const groupId = tx?.groupId || group?.id || null;

  await db.transaction('rw', [db.transactions, db.splitGroups, db.splitParticipants, db.splitLineItems], async () => {
    if (groupId) {
      await db.transactions.where('groupId').equals(groupId).delete();
      await db.splitGroups.delete(groupId);
      await db.splitParticipants.where('groupId').equals(groupId).delete();
      await db.splitLineItems.where('groupId').equals(groupId).delete();
    } else if (tx) {
      await db.transactions.delete(expenseId);
    }
  });
}

export async function deleteTransaction(txId: string): Promise<void> {
  return deleteExpense(txId);
}

export async function updateExpense(expenseId: string, updatedData: ExpensePayload): Promise<void> {
  const existingTx = await db.transactions.get(expenseId);
  const existingGroup = await db.splitGroups.get(expenseId);
  const existingGroupId = existingTx?.groupId || existingGroup?.id || null;

  const isMultiPerson = updatedData.beneficiaryIds.length > 1;

  if (updatedData.totalAmountPaise <= 0) {
    throw new Error('Amount must be greater than zero.');
  }
  if (!updatedData.description.trim()) {
    throw new Error('Description cannot be empty.');
  }

  await db.transaction('rw', [db.transactions, db.splitGroups, db.splitParticipants, db.splitLineItems], async () => {
    // 1. Delete old records for this expense
    if (existingGroupId) {
      await db.transactions.where('groupId').equals(existingGroupId).delete();
      await db.splitGroups.delete(existingGroupId);
      await db.splitParticipants.where('groupId').equals(existingGroupId).delete();
      await db.splitLineItems.where('groupId').equals(existingGroupId).delete();
    } else if (existingTx) {
      await db.transactions.delete(expenseId);
    }

    const now = Date.now();

    if (!isMultiPerson) {
      const receiverId = updatedData.beneficiaryIds[0];
      if (updatedData.payerId === receiverId) {
        throw new Error('Payer and beneficiary cannot be the same person.');
      }
      const newTx: Transaction = {
        id: existingTx?.id || ('tx_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5)),
        payerId: updatedData.payerId,
        receiverId,
        amountPaise: updatedData.totalAmountPaise,
        description: updatedData.description.trim(),
        category: updatedData.category,
        dateTimestamp: updatedData.dateTimestamp,
        type: TransactionType.EXPENSE,
        createdAt: existingTx?.createdAt || now
      };
      await db.transactions.add(newTx);
    } else {
      let splitAmounts: Record<string, number> = {};
      if (updatedData.splitAmounts && Object.keys(updatedData.splitAmounts).length > 0) {
        splitAmounts = updatedData.splitAmounts;
      } else {
        const eqMap = calculateEqualSplit(updatedData.totalAmountPaise, updatedData.beneficiaryIds);
        eqMap.forEach((amt, pId) => {
          splitAmounts[pId] = amt;
        });
      }

      const allocatedTotal = Object.values(splitAmounts).reduce((a, b) => a + b, 0);
      if (allocatedTotal !== updatedData.totalAmountPaise) {
        throw new Error(`Split total (${allocatedTotal}) does not match bill total (${updatedData.totalAmountPaise}).`);
      }

      const groupId = existingGroupId || ('split_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5));

      const group: SplitGroup = {
        id: groupId,
        payerId: updatedData.payerId,
        totalAmountPaise: updatedData.totalAmountPaise,
        description: updatedData.description.trim(),
        categoryName: updatedData.category,
        dateTimestamp: updatedData.dateTimestamp,
        createdAt: existingGroup?.createdAt || now
      };

      const participants: SplitParticipant[] = Object.entries(splitAmounts).map(([personId, totalSharePaise]) => ({
        id: 'sp_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
        groupId,
        personId,
        totalSharePaise
      }));

      const lineItems: SplitLineItem[] = [];
      if (updatedData.lineItemsMap) {
        Object.entries(updatedData.lineItemsMap).forEach(([personId, items]) => {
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
      }

      await db.splitGroups.add(group);
      await db.splitParticipants.bulkAdd(participants);
      if (lineItems.length > 0) {
        await db.splitLineItems.bulkAdd(lineItems);
      }

      const txs: Transaction[] = [];
      const payerId = updatedData.payerId;

      if (payerId === ME_ID) {
        for (const rId of updatedData.beneficiaryIds) {
          if (rId === ME_ID) continue;
          const share = splitAmounts[rId] || 0;
          if (share <= 0) continue;

          txs.push({
            id: 'tx_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
            payerId: ME_ID,
            receiverId: rId,
            amountPaise: share,
            description: updatedData.description.trim(),
            category: updatedData.category,
            dateTimestamp: updatedData.dateTimestamp,
            type: TransactionType.EXPENSE,
            createdAt: now,
            groupId
          });
        }
      } else {
        const myShare = splitAmounts[ME_ID] || 0;
        if (myShare > 0) {
          txs.push({
            id: 'tx_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
            payerId,
            receiverId: ME_ID,
            amountPaise: myShare,
            description: updatedData.description.trim(),
            category: updatedData.category,
            dateTimestamp: updatedData.dateTimestamp,
            type: TransactionType.EXPENSE,
            createdAt: now,
            groupId
          });
        }
      }

      if (txs.length > 0) {
        await db.transactions.bulkAdd(txs);
      }
    }
  });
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
    appVersion: APP_CONFIG.version,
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
  let dto: any;
  try {
    dto = JSON.parse(backupJsonStr);
  } catch (e) {
    throw new Error('Invalid JSON backup file.');
  }

  if (!dto.backupVersion || !Array.isArray(dto.people) || !Array.isArray(dto.transactions)) {
    throw new Error('Backup format invalid or corrupted.');
  }

  const normalizePersonId = (id: string) => {
    if (!id) return ME_ID;
    return id === 'me_user_id' || id === 'ME' ? ME_ID : String(id);
  };

  const cleanPeople = dto.people.map((p: any) => ({
    id: normalizePersonId(p.id),
    name: String(p.name || 'Unknown'),
    nickname: p.nickname ? String(p.nickname) : null,
    colorHex: p.colorHex ? String(p.colorHex) : '#00F0FF',
    upiId: p.upiId ? String(p.upiId) : null,
    isArchived: Boolean(p.isArchived),
    createdAt: Number(p.createdAt || Date.now())
  }));

  const cleanTransactions = dto.transactions.map((tx: any) => ({
    id: String(tx.id),
    payerId: normalizePersonId(tx.payerId),
    receiverId: normalizePersonId(tx.receiverId),
    amountPaise: Number(tx.amountPaise || 0),
    description: String(tx.description || ''),
    category: (typeof tx.category === 'string' ? tx.category : (tx.category?.name || 'OTHER')) as Category,
    dateTimestamp: Number(tx.dateTimestamp || Date.now()),
    type: (tx.type || 'EXPENSE') as TransactionType,
    createdAt: Number(tx.createdAt || Date.now()),
    groupId: tx.groupId ? String(tx.groupId) : null,
    ...(Array.isArray(tx.clearedForPersonIds) ? { clearedForPersonIds: tx.clearedForPersonIds.map(String) } : {}),
    ...(tx.isSystemAnchor ? { isSystemAnchor: true } : {}),
    ...(tx.personId ? { personId: normalizePersonId(tx.personId) } : {})
  }));

  const cleanSplitGroups = (dto.splitGroups || []).map((sg: any) => ({
    id: String(sg.id),
    payerId: normalizePersonId(sg.payerId),
    totalAmountPaise: Number(sg.totalAmountPaise || 0),
    description: String(sg.description || ''),
    categoryName: String(sg.categoryName || (typeof sg.category === 'string' ? sg.category : sg.category?.name) || 'OTHER'),
    dateTimestamp: Number(sg.dateTimestamp || Date.now()),
    createdAt: Number(sg.createdAt || Date.now())
  }));

  const cleanSplitParticipants = (dto.splitParticipants || []).map((sp: any) => ({
    id: String(sp.id),
    groupId: String(sp.groupId),
    personId: normalizePersonId(sp.personId),
    totalSharePaise: Number(sp.totalSharePaise || 0)
  }));

  const cleanSplitLineItems = (dto.splitLineItems || []).map((li: any) => ({
    id: String(li.id),
    groupId: String(li.groupId),
    personId: normalizePersonId(li.personId),
    name: String(li.name || ''),
    amountPaise: Number(li.amountPaise || 0)
  }));

  // Safety backup before wipe
  const currentBackup = await exportBackup();

  try {
    await db.transaction('rw', [db.people, db.transactions, db.splitGroups, db.splitParticipants, db.splitLineItems, db.settings], async () => {
      await db.people.clear();
      await db.transactions.clear();
      await db.splitGroups.clear();
      await db.splitParticipants.clear();
      await db.splitLineItems.clear();

      await db.people.bulkAdd(cleanPeople);
      if (cleanTransactions.length > 0) await db.transactions.bulkAdd(cleanTransactions);
      if (cleanSplitGroups.length > 0) await db.splitGroups.bulkAdd(cleanSplitGroups);
      if (cleanSplitParticipants.length > 0) await db.splitParticipants.bulkAdd(cleanSplitParticipants);
      if (cleanSplitLineItems.length > 0) await db.splitLineItems.bulkAdd(cleanSplitLineItems);

      await db.settings.put({ key: 'has_seeded', value: true });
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
  await db.transaction('rw', [db.people, db.transactions, db.splitGroups, db.splitParticipants, db.splitLineItems, db.settings, db.favoriteItems], async () => {
    await db.people.clear();
    await db.transactions.clear();
    await db.splitGroups.clear();
    await db.splitParticipants.clear();
    await db.splitLineItems.clear();
    await db.favoriteItems.clear();
    await db.settings.put({ key: 'has_seeded', value: true });
  });
  await ensureDefaultUser();
  await seedDefaultFavoriteItems();
}

/* ==========================================================================
   FAVORITE ITEMS CATALOG REPOSITORY
   ========================================================================== */

export async function getFavoriteItems(): Promise<FavoriteItem[]> {
  return db.favoriteItems.orderBy('createdAt').toArray();
}

export async function addFavoriteItem(item: Omit<FavoriteItem, 'id' | 'createdAt'>): Promise<string> {
  const id = 'fav_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4);
  const newItem: FavoriteItem = {
    ...item,
    id,
    createdAt: Date.now()
  };
  await db.favoriteItems.put(newItem);
  return id;
}

export async function updateFavoriteItem(id: string, item: Partial<FavoriteItem>): Promise<void> {
  await db.favoriteItems.update(id, item);
}

export async function deleteFavoriteItem(id: string): Promise<void> {
  await db.favoriteItems.delete(id);
}

export async function seedDefaultFavoriteItems(): Promise<void> {
  const count = await db.favoriteItems.count();
  if (count === 0) {
    const defaults: Array<Omit<FavoriteItem, 'id' | 'createdAt'>> = [
      { name: 'Milk', defaultAmountPaise: 3300, category: Category.GROCERIES, defaultSplitType: 'EQUAL' },
      { name: 'Water', defaultAmountPaise: 2000, category: Category.DRINKS, defaultSplitType: 'EQUAL' },
      { name: 'Eggs', defaultAmountPaise: 6000, category: Category.FOOD, defaultSplitType: 'EQUAL' },
      { name: 'Snacks', defaultAmountPaise: 5000, category: Category.FOOD, defaultSplitType: 'EQUAL' }
    ];
    for (const d of defaults) {
      await addFavoriteItem(d);
    }
  }
}

function getRandomNeonColor(): string {
  const colors = ['#00F0FF', '#00FF66', '#FF007F', '#FFE600', '#9D00FF', '#FF6B00'];
  return colors[Math.floor(Math.random() * colors.length)];
}

/* ==========================================================================
   SAFE HISTORY CLEANUP & BALANCE ANCHOR REPOSITORY
   ========================================================================== */

export interface ClearHistoryOptions {
  personId: string;
  startTimestamp?: number;
  endTimestamp?: number;
  clearExpenses?: boolean;
  deleteSettlements?: boolean;
}

export interface ClearHistoryPreview {
  expensesCount: number;
  settlementsCount: number;
  currentBalancePaise: number;
}

export interface ClearHistoryResult {
  clearedExpensesCount: number;
  deletedSettlementsCount: number;
  garbageCollectedCount: number;
  beforeBalancePaise: number;
  afterBalancePaise: number;
  driftPaise: number;
  anchorCreated: boolean;
}

function isTxInPersonScope(
  tx: Transaction,
  personId: string,
  startTimestamp?: number,
  endTimestamp?: number
): boolean {
  if (tx.isSystemAnchor || tx.type === TransactionType.BALANCE_ANCHOR) return false;
  const involvesPerson =
    (tx.payerId === personId && tx.receiverId === ME_ID) ||
    (tx.payerId === ME_ID && tx.receiverId === personId);
  if (!involvesPerson) return false;
  if (startTimestamp !== undefined && tx.dateTimestamp < startTimestamp) return false;
  if (endTimestamp !== undefined && tx.dateTimestamp > endTimestamp) return false;
  return true;
}

export function computeClearHistoryPreview(
  person: Person,
  transactions: Transaction[],
  options: Omit<ClearHistoryOptions, 'personId'>
): ClearHistoryPreview {
  const { startTimestamp, endTimestamp, clearExpenses = true, deleteSettlements = false } = options;
  let expensesCount = 0;
  let settlementsCount = 0;

  for (const tx of transactions) {
    if (!isTxInPersonScope(tx, person.id, startTimestamp, endTimestamp)) continue;

    if (tx.type === TransactionType.EXPENSE && clearExpenses) {
      if (!tx.clearedForPersonIds?.includes(person.id)) {
        expensesCount++;
      }
    } else if (tx.type === TransactionType.SETTLEMENT && deleteSettlements) {
      settlementsCount++;
    }
  }

  const currentBalancePaise = calculateRoommateBalance(person, transactions).netAmountPaise;
  return { expensesCount, settlementsCount, currentBalancePaise };
}

export async function clearPersonHistory(options: ClearHistoryOptions): Promise<ClearHistoryResult> {
  const {
    personId,
    startTimestamp,
    endTimestamp,
    clearExpenses = true,
    deleteSettlements = false
  } = options;

  if (personId === ME_ID) {
    throw new Error('Cannot clear history for ME.');
  }

  return db.transaction(
    'rw',
    [db.people, db.transactions, db.splitGroups, db.splitParticipants, db.splitLineItems],
    async () => {
      const person = await db.people.get(personId);
      if (!person) {
        throw new Error(`Person not found: ${personId}`);
      }

      // Step A (Snapshot): Compute beforeBalancePaise using balanceEngine
      const allTxsBefore = await db.transactions.toArray();
      const beforeBalancePaise = calculateRoommateBalance(person, allTxsBefore).netAmountPaise;

      // Step B (Clear/Delete): Update clearedForPersonIds on shared expenses, garbage collect, and delete settlements
      let clearedExpensesCount = 0;
      let deletedSettlementsCount = 0;
      let garbageCollectedCount = 0;
      const affectedGroupIds = new Set<string>();

      for (const tx of allTxsBefore) {
        if (!isTxInPersonScope(tx, personId, startTimestamp, endTimestamp)) continue;

        if (tx.type === TransactionType.EXPENSE && clearExpenses) {
          if (tx.clearedForPersonIds?.includes(personId)) continue;

          const updatedCleared = Array.from(new Set([...(tx.clearedForPersonIds || []), personId]));
          await db.transactions.update(tx.id, { clearedForPersonIds: updatedCleared });
          clearedExpensesCount++;

          if (tx.groupId) {
            affectedGroupIds.add(tx.groupId);
            const group = await db.splitGroups.get(tx.groupId);
            if (group) {
              const groupCleared = Array.from(new Set([...(group.clearedForPersonIds || []), personId]));
              await db.splitGroups.update(tx.groupId, { clearedForPersonIds: groupCleared });
            }
          } else {
            // 1-on-1 expense: all non-user participants (just personId) are now cleared -> garbage collect
            await db.transactions.delete(tx.id);
            garbageCollectedCount++;
          }
        } else if (tx.type === TransactionType.SETTLEMENT && deleteSettlements) {
          await db.transactions.delete(tx.id);
          deletedSettlementsCount++;
        }
      }

      // Garbage Collection for affected multi-person split bills:
      // Only permanently delete once ALL non-user participants on that bill are present in clearedForPersonIds
      for (const groupId of affectedGroupIds) {
        const groupTxs = await db.transactions.where('groupId').equals(groupId).toArray();
        const allParticipantsCleared = groupTxs.every((gtx) => {
          const otherPersonId = gtx.payerId === ME_ID ? gtx.receiverId : gtx.payerId;
          return gtx.clearedForPersonIds?.includes(otherPersonId);
        });

        if (allParticipantsCleared) {
          await db.transactions.where('groupId').equals(groupId).delete();
          await db.splitGroups.delete(groupId);
          await db.splitParticipants.where('groupId').equals(groupId).delete();
          await db.splitLineItems.where('groupId').equals(groupId).delete();
          garbageCollectedCount += groupTxs.length;
        }
      }

      // Step C (Verify): Recompute afterBalancePaise
      const allTxsAfter = await db.transactions.toArray();
      const afterBalancePaise = calculateRoommateBalance(person, allTxsAfter).netAmountPaise;

      // Step D (Anchor): Insert invisible BALANCE_ANCHOR if driftPaise !== 0
      const driftPaise = beforeBalancePaise - afterBalancePaise;
      let anchorCreated = false;

      if (driftPaise !== 0) {
        const now = Date.now();
        const anchorTx: Transaction = {
          id: 'anchor_' + now + '_' + Math.random().toString(36).substr(2, 5),
          payerId: driftPaise >= 0 ? personId : ME_ID,
          receiverId: driftPaise >= 0 ? ME_ID : personId,
          personId,
          amountPaise: driftPaise,
          description: 'System Balance Anchor',
          category: Category.OTHER,
          dateTimestamp: now,
          type: TransactionType.BALANCE_ANCHOR,
          createdAt: now,
          isSystemAnchor: true
        };
        await db.transactions.add(anchorTx);
        anchorCreated = true;
      }

      return {
        clearedExpensesCount,
        deletedSettlementsCount,
        garbageCollectedCount,
        beforeBalancePaise,
        afterBalancePaise,
        driftPaise,
        anchorCreated
      };
    }
  );
}

export async function deleteSettlementSafely(settlementId: string): Promise<ClearHistoryResult> {
  return db.transaction('rw', [db.people, db.transactions], async () => {
    const tx = await db.transactions.get(settlementId);
    if (!tx) {
      throw new Error(`Settlement not found: ${settlementId}`);
    }
    if (tx.type !== TransactionType.SETTLEMENT) {
      throw new Error('Transaction is not a settlement.');
    }

    const personId = tx.payerId === ME_ID ? tx.receiverId : tx.payerId;
    const person = await db.people.get(personId);
    if (!person) {
      throw new Error(`Person not found: ${personId}`);
    }

    // Step A (Snapshot)
    const allTxsBefore = await db.transactions.toArray();
    const beforeBalancePaise = calculateRoommateBalance(person, allTxsBefore).netAmountPaise;

    // Step B (Delete)
    await db.transactions.delete(settlementId);

    // Step C (Verify)
    const allTxsAfter = await db.transactions.toArray();
    const afterBalancePaise = calculateRoommateBalance(person, allTxsAfter).netAmountPaise;

    // Step D (Anchor)
    const driftPaise = beforeBalancePaise - afterBalancePaise;
    let anchorCreated = false;

    if (driftPaise !== 0) {
      const now = Date.now();
      const anchorTx: Transaction = {
        id: 'anchor_' + now + '_' + Math.random().toString(36).substr(2, 5),
        payerId: driftPaise >= 0 ? personId : ME_ID,
        receiverId: driftPaise >= 0 ? ME_ID : personId,
        personId,
        amountPaise: driftPaise,
        description: 'System Balance Anchor',
        category: Category.OTHER,
        dateTimestamp: now,
        type: TransactionType.BALANCE_ANCHOR,
        createdAt: now,
        isSystemAnchor: true
      };
      await db.transactions.add(anchorTx);
      anchorCreated = true;
    }

    return {
      clearedExpensesCount: 0,
      deletedSettlementsCount: 1,
      garbageCollectedCount: 1,
      beforeBalancePaise,
      afterBalancePaise,
      driftPaise,
      anchorCreated
    };
  });
}

