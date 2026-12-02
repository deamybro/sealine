import type { EncryptedCase } from "../model.js";

const STORAGE_KEY = "sealine:encrypted-cases:v1";

export function loadCases(): EncryptedCase[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as EncryptedCase[]) : [];
  } catch {
    return [];
  }
}

export function saveCase(record: EncryptedCase): EncryptedCase[] {
  const records = loadCases();
  const next = [record, ...records.filter((item) => item.id !== record.id)];
  localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  return next;
}

export function updateCase(id: string, patch: Partial<EncryptedCase>): EncryptedCase[] {
  const next = loadCases().map((item) => (item.id === id ? { ...item, ...patch } : item));
  localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  return next;
}
