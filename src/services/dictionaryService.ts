import { 
  collection, 
  doc, 
  setDoc, 
  getDocs, 
  deleteDoc, 
  query, 
  where,
  serverTimestamp,
  type Timestamp
} from "firebase/firestore";
import { db, auth } from "../lib/firebase";

export interface DictionaryEntry {
  mm: string;
  en: string;
  userId: string;
  createdAt: Timestamp | any;
}

export interface Dictionary {
  [mm: string]: string;
}

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
  }
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Convert MM word to a valid Firestore ID (simple sanitization)
function mmToId(mm: string): string {
  return btoa(unescape(encodeURIComponent(mm))).replace(/\//g, '_').replace(/\+/g, '-').replace(/=/g, '');
}

export async function getDictionaryFromFirestore(): Promise<Dictionary> {
  const user = auth.currentUser;
  if (!user) return {};

  const path = `users/${user.uid}/dictionary`;
  try {
    const q = query(collection(db, path));
    const snapshot = await getDocs(q);
    const dict: Dictionary = {};
    snapshot.forEach(doc => {
      const data = doc.data() as DictionaryEntry;
      dict[data.mm] = data.en;
    });
    return dict;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return {};
  }
}

export async function saveWordToFirestore(mm: string, en: string) {
  const user = auth.currentUser;
  if (!user) return;

  const id = mmToId(mm);
  const path = `users/${user.uid}/dictionary/${id}`;
  try {
    await setDoc(doc(db, path), {
      mm,
      en: en.toLowerCase(),
      userId: user.uid,
      createdAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveMultipleWordsToFirestore(words: { mm: string; en: string }[]) {
  const user = auth.currentUser;
  if (!user) return;

  // For simplicity using individual writes, 
  // but in production consider WriteBatch for performance
  for (const { mm, en } of words) {
    await saveWordToFirestore(mm, en);
  }
}

export async function deleteWordFromFirestore(mm: string) {
  const user = auth.currentUser;
  if (!user) return;

  const id = mmToId(mm);
  const path = `users/${user.uid}/dictionary/${id}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// Keep legacy exports for compatibility during refactoring if needed,
// but they'll mostly be replaced by the async versions.
export function getDictionary(): Dictionary {
  // This will return an empty dict initially, App.tsx should manage syncing
  return {};
}

export function saveMultipleWords(words: { mm: string; en: string }[]) {
  saveMultipleWordsToFirestore(words);
}

export function lookupWord(mm: string, dict: Dictionary): string | undefined {
  return dict[mm];
}

export function deleteWord(mm: string) {
  deleteWordFromFirestore(mm);
}
