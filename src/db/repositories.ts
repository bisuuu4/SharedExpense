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
  FavoriteItem,
  Account,
  AccountType,
  AccountTransaction,
  AccountTransactionType,
  PassbookEntry
} from '../types';
import { calculateEqualSplit } from '../domain/splitEngine';
import { calculateGlobalBalanceSummary } from '../domain/balanceEngine';
import { GlobalBalanceSummary } from '../types';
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

  await db.transaction('rw', [db.transactions, db.splitGroups, db.splitParticipants, db.splitLineItems, db.accountTransactions], async () => {
    if (groupId) {
      await db.transactions.where('groupId').equals(groupId).delete();
      await db.splitGroups.delete(groupId);
      await db.splitParticipants.where('groupId').equals(groupId).delete();
      await db.splitLineItems.where('groupId').equals(groupId).delete();
      await db.accountTransactions.where('relatedExpenseId').equals(groupId).delete();
    } else if (tx) {
      await db.transactions.delete(expenseId);
    }
    await db.accountTransactions.where('relatedExpenseId').equals(expenseId).delete();
  });
}

export async function deleteTransaction(txId: string): Promise<void> {
  return deleteExpense(txId);
}

export async function clearAllData(): Promise<void> {
  await db.transaction('rw', [db.people, db.transactions, db.splitGroups, db.splitParticipants, db.splitLineItems, db.settings, db.favoriteItems, db.accounts, db.accountTransactions], async () => {
    await db.people.clear();
    await db.transactions.clear();
    await db.splitGroups.clear();
    await db.splitParticipants.clear();
    await db.splitLineItems.clear();
    await db.favoriteItems.clear();
    await db.accounts.clear();
    await db.accountTransactions.clear();
    await db.settings.put({ key: 'has_seeded', value: true });
  });
  await ensureDefaultUser();
  await seedDefaultFavoriteItems();
  await seedDefaultAccounts();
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
    groupId: tx.groupId ? String(tx.groupId) : null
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
   CASHBOOK & BANK PASSBOOK REPOSITORY
   ========================================================================== */

export async function getAccounts(): Promise<Account[]> {
  return db.accounts.filter((a) => !a.isArchived).toArray();
}

export async function getDefaultPrimaryAccount(): Promise<Account | null> {
  const accounts = await getAccounts();
  const primary = accounts.find((a) => a.isDefaultPrimary);
  return primary || accounts[0] || null;
}

export async function addAccount(accountData: {
  name: string;
  type: AccountType;
  colorHex?: string;
  initialBalancePaise?: number;
  isDefaultPrimary?: boolean;
}): Promise<string> {
  const id = 'acc_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4);
  const safeInitialPaise = Math.round(accountData.initialBalancePaise || 0);

  if (accountData.isDefaultPrimary) {
    const all = await db.accounts.toArray();
    for (const a of all) {
      if (a.isDefaultPrimary) {
        await db.accounts.update(a.id, { isDefaultPrimary: false });
      }
    }
  }

  const newAccount: Account = {
    id,
    name: accountData.name.trim(),
    type: accountData.type,
    colorHex: accountData.colorHex || '#00F0FF',
    initialBalancePaise: safeInitialPaise,
    isDefaultPrimary: Boolean(accountData.isDefaultPrimary),
    isArchived: false,
    createdAt: Date.now()
  };

  await db.accounts.put(newAccount);
  return id;
}

export async function updateAccount(id: string, updates: Partial<Account>): Promise<void> {
  if (updates.isDefaultPrimary) {
    const all = await db.accounts.toArray();
    for (const a of all) {
      if (a.id !== id && a.isDefaultPrimary) {
        await db.accounts.update(a.id, { isDefaultPrimary: false });
      }
    }
  }
  await db.accounts.update(id, updates);
}

export async function deleteAccount(id: string): Promise<void> {
  await db.accounts.update(id, { isArchived: true, isDefaultPrimary: false });
  const remaining = await db.accounts.filter((a) => !a.isArchived && a.id !== id).toArray();
  if (remaining.length > 0 && !remaining.some((a) => a.isDefaultPrimary)) {
    await db.accounts.update(remaining[0].id, { isDefaultPrimary: true });
  }
}

export async function seedDefaultAccounts(): Promise<void> {
  const count = await db.accounts.count();
  if (count === 0) {
    const defaultPrimary: Account = {
      id: 'acc_primary_bank',
      name: 'Primary Bank',
      type: 'BANK',
      colorHex: '#00F0FF',
      initialBalancePaise: 0,
      isDefaultPrimary: true,
      isArchived: false,
      createdAt: Date.now()
    };
    const defaultCash: Account = {
      id: 'acc_cash_wallet',
      name: 'Cash Wallet',
      type: 'CASH',
      colorHex: '#00FF66',
      initialBalancePaise: 0,
      isDefaultPrimary: false,
      isArchived: false,
      createdAt: Date.now() + 1
    };
    await db.accounts.bulkAdd([defaultPrimary, defaultCash]);
  }
}

// ENFORCER #1: Double-Entry Account Transfer
export async function transferBetweenAccounts(
  sourceAccountId: string,
  targetAccountId: string,
  amountPaise: number,
  description: string,
  timestamp?: number
): Promise<void> {
  const now = Date.now();
  const dateTimestamp = timestamp || now;
  const safePaise = Math.round(amountPaise);

  if (safePaise <= 0) throw new Error('Transfer amount must be greater than zero.');
  if (sourceAccountId === targetAccountId) throw new Error('Source and target accounts must be different.');

  const sourceAcc = await db.accounts.get(sourceAccountId);
  const targetAcc = await db.accounts.get(targetAccountId);

  if (!sourceAcc || !targetAcc) throw new Error('Invalid account selected.');

  const pairId = 'tr_pair_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4);
  const cleanNote = description.trim();

  // Record A: TRANSFER_OUT from source
  const recordA: AccountTransaction = {
    id: 'at_tr_out_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
    accountId: sourceAccountId,
    toAccountId: targetAccountId,
    transferPairId: pairId,
    amountPaise: safePaise,
    type: AccountTransactionType.TRANSFER_OUT,
    description: `Transfer to ${targetAcc.name}${cleanNote ? ': ' + cleanNote : ''}`,
    category: Category.OTHER,
    dateTimestamp,
    createdAt: now
  };

  // Record B: TRANSFER_IN to target
  const recordB: AccountTransaction = {
    id: 'at_tr_in_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
    accountId: targetAccountId,
    toAccountId: sourceAccountId,
    transferPairId: pairId,
    amountPaise: safePaise,
    type: AccountTransactionType.TRANSFER_IN,
    description: `Transfer from ${sourceAcc.name}${cleanNote ? ': ' + cleanNote : ''}`,
    category: Category.OTHER,
    dateTimestamp,
    createdAt: now + 1
  };

  await db.transaction('rw', [db.accountTransactions], async () => {
    await db.accountTransactions.bulkAdd([recordA, recordB]);
  });
}

// Add Personal Income / Personal Expense
export async function addPersonalAccountTransaction(
  accountId: string,
  amountPaise: number,
  type: AccountTransactionType.EXPENSE_OUT | AccountTransactionType.INCOME_IN,
  description: string,
  category: Category,
  timestamp?: number
): Promise<void> {
  const now = Date.now();
  const dateTimestamp = timestamp || now;
  const safePaise = Math.round(amountPaise);

  if (safePaise <= 0) throw new Error('Amount must be greater than zero.');
  const acc = await db.accounts.get(accountId);
  if (!acc) throw new Error('Account not found.');

  const tx: AccountTransaction = {
    id: 'at_pers_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
    accountId,
    amountPaise: safePaise,
    type,
    description: description.trim(),
    category,
    dateTimestamp,
    createdAt: now
  };

  await db.accountTransactions.add(tx);
}

// ENFORCER #2: Contextual Dynamic Running Balance Calculation Engine
export async function getPassbookEntries(filterAccountId?: string | 'ALL'): Promise<PassbookEntry[]> {
  const activeAccounts = await getAccounts();
  const accountMap = new Map<string, Account>();
  activeAccounts.forEach((a) => accountMap.set(a.id, a));

  let txs: AccountTransaction[] = [];
  const isSingle = filterAccountId && filterAccountId !== 'ALL';

  if (isSingle) {
    txs = await db.accountTransactions.where('accountId').equals(filterAccountId).toArray();
  } else {
    const activeIds = new Set(activeAccounts.map((a) => a.id));
    const allTxs = await db.accountTransactions.toArray();
    txs = allTxs.filter((t) => activeIds.has(t.accountId));
  }

  // Sort chronological ASCENDING for calculation
  txs.sort((a, b) => {
    if (a.dateTimestamp !== b.dateTimestamp) return a.dateTimestamp - b.dateTimestamp;
    return a.createdAt - b.createdAt;
  });

  // Calculate starting balance dynamically:
  // Single Account -> starting balance = specific account's initialBalancePaise
  // All Accounts -> starting balance = sum of all active accounts' initialBalancePaise
  let runningBalance = 0;
  if (isSingle) {
    const acc = accountMap.get(filterAccountId);
    runningBalance = acc?.initialBalancePaise || 0;
  } else {
    activeAccounts.forEach((a) => {
      runningBalance += a.initialBalancePaise || 0;
    });
  }

  const entries: PassbookEntry[] = txs.map((tx) => {
    const isCredit = tx.type === AccountTransactionType.INCOME_IN || tx.type === AccountTransactionType.TRANSFER_IN;

    if (isCredit) {
      runningBalance += tx.amountPaise;
    } else {
      runningBalance -= tx.amountPaise;
    }

    const acc = accountMap.get(tx.accountId);

    return {
      ...tx,
      runningBalancePaise: runningBalance,
      accountName: acc?.name || 'Account',
      accountColorHex: acc?.colorHex || '#00F0FF',
      accountType: acc?.type || 'BANK'
    };
  });

  // Return sorted DESCENDING (newest first) for UI display
  return entries.reverse();
}

// Calculate Live Account Balances & Master Net Worth
export async function getAccountBalances(): Promise<Array<{ account: Account; currentBalancePaise: number }>> {
  const accounts = await getAccounts();
  const allTxs = await db.accountTransactions.toArray();

  return accounts.map((account) => {
    const txs = allTxs.filter((t) => t.accountId === account.id);
    let net = account.initialBalancePaise;

    txs.forEach((tx) => {
      if (tx.type === AccountTransactionType.INCOME_IN || tx.type === AccountTransactionType.TRANSFER_IN) {
        net += tx.amountPaise;
      } else {
        net -= tx.amountPaise;
      }
    });

    return {
      account,
      currentBalancePaise: net
    };
  });
}

// Record Flat Expense or Settlement in Passbook
export async function recordAccountExpenseOut(
  accountId: string,
  amountPaise: number,
  description: string,
  category: Category,
  dateTimestamp: number,
  relatedExpenseId?: string
): Promise<void> {
  const safePaise = Math.round(amountPaise);
  if (safePaise <= 0 || !accountId) return;

  const at: AccountTransaction = {
    id: 'at_exp_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
    accountId,
    amountPaise: safePaise,
    type: AccountTransactionType.EXPENSE_OUT,
    description: description.trim(),
    category,
    dateTimestamp,
    relatedExpenseId,
    createdAt: Date.now()
  };

  await db.accountTransactions.add(at);
}

export async function recordAccountSettlement(
  accountId: string,
  amountPaise: number,
  isIncoming: boolean,
  description: string,
  dateTimestamp: number,
  relatedSettlementId?: string
): Promise<void> {
  const safePaise = Math.round(amountPaise);
  if (safePaise <= 0 || !accountId) return;

  const at: AccountTransaction = {
    id: 'at_set_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
    accountId,
    amountPaise: safePaise,
    type: isIncoming ? AccountTransactionType.INCOME_IN : AccountTransactionType.SETTLEMENT_PAY,
    description: description.trim(),
    category: Category.OTHER,
    dateTimestamp,
    relatedSettlementId,
    createdAt: Date.now()
  };

  await db.accountTransactions.add(at);
}

export async function getGlobalBalanceSummary(): Promise<GlobalBalanceSummary> {
  const people = await db.people.toArray();
  const txs = await db.transactions.toArray();
  return calculateGlobalBalanceSummary(people, txs);
}



