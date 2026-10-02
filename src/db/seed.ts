import { addPerson, addTransaction, updateUserProfile, seedDefaultFavoriteItems, seedDefaultAccounts } from './repositories';
import { db, ensureDefaultUser } from './database';
import { Category, ME_ID } from '../types';

export async function seedInitialDataIfNeeded(): Promise<void> {
  await ensureDefaultUser();
  await seedDefaultFavoriteItems();
  await seedDefaultAccounts();
  
  // Check if initial seed has already run or if user explicitly cleared data
  const hasSeededSetting = await db.settings.get('has_seeded');
  if (hasSeededSetting?.value === true) return;

  const roommateCount = await db.people.where('id').notEqual(ME_ID).count();
  if (roommateCount > 0) {
    await db.settings.put({ key: 'has_seeded', value: true });
    return;
  }

  await updateUserProfile('Bisu', 'bisu@upi', '#00F0FF');

  const rahul = await addPerson('Rahul', 'Rahul', '#00F0FF', 'rahul@upi');
  const aman = await addPerson('Aman', 'Aman', '#00FF66', 'aman@upi');
  const rakesh = await addPerson('Rakesh', 'Rakesh', '#FF007F');
  const suman = await addPerson('Suman', 'Suman', '#FFE600');
  const akash = await addPerson('Akash', 'Akash', '#9D00FF');

  const now = Date.now();
  const day = 86400000;

  await addTransaction(rahul.id, ME_ID, 12000, 'Dinner', Category.FOOD, now - 5 * day);
  await addTransaction(ME_ID, rahul.id, 8000, 'Cold Drink', Category.DRINKS, now - 4 * day);
  await addTransaction(aman.id, ME_ID, 15000, 'Breakfast', Category.FOOD, now - 3 * day);
  await addTransaction(ME_ID, suman.id, 10000, 'Lunch', Category.FOOD, now - 2 * day);
  await addTransaction(rakesh.id, ME_ID, 20000, 'Dinner', Category.FOOD, now - day);
  await addTransaction(akash.id, ME_ID, 5000, 'Tea', Category.DRINKS, now);

  await db.settings.put({ key: 'has_seeded', value: true });
}

export async function forceSeedData(): Promise<void> {
  await updateUserProfile('Bisu', 'bisu@upi', '#00F0FF');
  await seedDefaultFavoriteItems();

  const rahul = await addPerson('Rahul', 'Rahul', '#00F0FF', 'rahul@upi');
  const aman = await addPerson('Aman', 'Aman', '#00FF66', 'aman@upi');
  const rakesh = await addPerson('Rakesh', 'Rakesh', '#FF007F');
  const suman = await addPerson('Suman', 'Suman', '#FFE600');
  const akash = await addPerson('Akash', 'Akash', '#9D00FF');

  const now = Date.now();
  const day = 86400000;

  await addTransaction(rahul.id, ME_ID, 12000, 'Dinner', Category.FOOD, now - 5 * day);
  await addTransaction(ME_ID, rahul.id, 8000, 'Cold Drink', Category.DRINKS, now - 4 * day);
  await addTransaction(aman.id, ME_ID, 15000, 'Breakfast', Category.FOOD, now - 3 * day);
  await addTransaction(ME_ID, suman.id, 10000, 'Lunch', Category.FOOD, now - 2 * day);
  await addTransaction(rakesh.id, ME_ID, 20000, 'Dinner', Category.FOOD, now - day);
  await addTransaction(akash.id, ME_ID, 5000, 'Tea', Category.DRINKS, now);

  await db.settings.put({ key: 'has_seeded', value: true });
}

