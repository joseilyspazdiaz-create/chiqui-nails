import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  ClientLoyalty,
  extractDigits,
  getTodayLocalISO,
  normalizeText,
  sha256Hex,
  tokenizeName,
} from '../types/loyalty';

export const DEFAULT_PASSPHRASE = 'nails';

function parseTimestamp(value: unknown): Date | null {
  if (value instanceof Timestamp) {
    return value.toDate();
  }
  return null;
}

function mapClientDoc(id: string, data: Record<string, unknown>): ClientLoyalty {
  return {
    id,
    name: typeof data.name === 'string' ? data.name : '',
    nameNormalized: typeof data.nameNormalized === 'string' ? data.nameNormalized : '',
    nameTokens: Array.isArray(data.nameTokens)
      ? data.nameTokens.filter((t): t is string => typeof t === 'string')
      : [],
    phone: typeof data.phone === 'string' ? data.phone : '',
    phoneDigits: typeof data.phoneDigits === 'string' ? data.phoneDigits : '',
    hearts: typeof data.hearts === 'number' ? Math.max(0, Math.min(5, Math.floor(data.hearts))) : 0,
    lastVisit: typeof data.lastVisit === 'string' ? data.lastVisit : getTodayLocalISO(),
    markedForDeletion: Boolean(data.markedForDeletion),
    createdAt: parseTimestamp(data.createdAt),
    updatedAt: parseTimestamp(data.updatedAt),
  };
}

export async function verifyAdminPassphrase(
  inputPhrase: string
): Promise<{ valid: boolean; proofHash: string }> {
  const clean = inputPhrase.trim().toLowerCase();
  if (!clean) {
    return { valid: false, proofHash: '' };
  }

  const inputHash = await sha256Hex(clean);
  const securityRef = doc(db, 'settings', 'security');
  const path = 'settings/security';

  let activeHash = '';
  let exists = false;

  try {
    const snap = await getDoc(securityRef);
    if (snap.exists()) {
      exists = true;
      const data = snap.data();
      activeHash = typeof data.passphraseHash === 'string' ? data.passphraseHash : '';
    } else {
      activeHash = await sha256Hex(DEFAULT_PASSPHRASE);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (inputHash !== activeHash) {
    return { valid: false, proofHash: '' };
  }

  if (!exists) {
    try {
      await setDoc(securityRef, {
        passphraseHash: inputHash,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }

  return { valid: true, proofHash: inputHash };
}

export async function updateAdminPassphrase(
  currentProofHash: string,
  newPhrase: string
): Promise<string> {
  const clean = newPhrase.trim().toLowerCase();
  if (clean.length < 3 || clean.length > 64) {
    throw new Error('La nueva frase secreta debe tener entre 3 y 64 caracteres.');
  }

  const newHash = await sha256Hex(clean);
  const securityRef = doc(db, 'settings', 'security');
  const path = 'settings/security';

  try {
    await updateDoc(securityRef, {
      passphraseHash: newHash,
      previousHash: currentProofHash,
      updatedAt: serverTimestamp(),
    });
    return newHash;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function findClientsByQuery(searchQuery: string): Promise<ClientLoyalty[]> {
  const normalizedQuery = normalizeText(searchQuery);
  const digitsQuery = extractDigits(searchQuery);
  if (!normalizedQuery && !digitsQuery) {
    return [];
  }

  const path = 'clients';
  try {
    const q = query(
      collection(db, 'clients'),
      where('markedForDeletion', '==', false),
      limit(200)
    );
    const snapshot = await getDocs(q);
    const allClients = snapshot.docs.map((d) => mapClientDoc(d.id, d.data()));

    const exactMatches: ClientLoyalty[] = [];
    const partialMatches: ClientLoyalty[] = [];

    for (const client of allClients) {
      const phoneMatchesExact = digitsQuery.length >= 4 && client.phoneDigits === digitsQuery;
      const phoneMatchesSuffix =
        digitsQuery.length >= 4 && client.phoneDigits.endsWith(digitsQuery);
      const nameMatchesExact =
        normalizedQuery.length > 0 && client.nameNormalized === normalizedQuery;
      const nameMatchesPartial =
        normalizedQuery.length > 0 &&
        (client.nameNormalized.includes(normalizedQuery) ||
          client.nameTokens.some((token) => token.startsWith(normalizedQuery)));

      if (phoneMatchesExact || nameMatchesExact) {
        exactMatches.push(client);
      } else if (phoneMatchesSuffix || nameMatchesPartial) {
        partialMatches.push(client);
      }
    }

    return [...exactMatches, ...partialMatches];
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeToClient(
  clientId: string,
  onData: (client: ClientLoyalty | null) => void,
  onError: (error: Error) => void
): Unsubscribe {
  const path = `clients/${clientId}`;
  return onSnapshot(
    doc(db, 'clients', clientId),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const mapped = mapClientDoc(snap.id, snap.data());
      if (mapped.markedForDeletion) {
        onData(null);
        return;
      }
      onData(mapped);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeToAllClients(
  onData: (clients: ClientLoyalty[]) => void,
  onError: (error: Error) => void
): Unsubscribe {
  const path = 'clients';
  const q = query(
    collection(db, 'clients'),
    where('markedForDeletion', '==', false),
    limit(200)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => mapClientDoc(d.id, d.data()));
      list.sort((a, b) => {
        const timeA = a.updatedAt?.getTime() ?? 0;
        const timeB = b.updatedAt?.getTime() ?? 0;
        if (timeB !== timeA) return timeB - timeA;
        return a.name.localeCompare(b.name, 'es');
      });
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function registerClient(
  input: { name: string; phone: string; lastVisit: string },
  adminProof: string
): Promise<string> {
  const cleanName = input.name.trim().slice(0, 80);
  const cleanPhone = input.phone.trim().slice(0, 25);
  const digits = extractDigits(cleanPhone).slice(0, 20);
  const normalized = normalizeText(cleanName).slice(0, 80);
  const tokens = tokenizeName(cleanName);
  const visitDate = /^\d{4}-\d{2}-\d{2}$/.test(input.lastVisit)
    ? input.lastVisit
    : getTodayLocalISO();

  if (cleanName.length < 1) {
    throw new Error('Ingresa el nombre de la clienta.');
  }
  if (digits.length < 5) {
    throw new Error('Ingresa un número de WhatsApp válido (mínimo 5 dígitos).');
  }

  const newDocRef = doc(collection(db, 'clients'));
  const path = `clients/${newDocRef.id}`;

  try {
    await setDoc(newDocRef, {
      name: cleanName,
      nameNormalized: normalized,
      nameTokens: tokens.length > 0 ? tokens : [normalized],
      phone: cleanPhone,
      phoneDigits: digits,
      hearts: 0,
      lastVisit: visitDate,
      markedForDeletion: false,
      adminProof,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return newDocRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateClientHearts(
  client: ClientLoyalty,
  slotIndex: number,
  adminProof: string
): Promise<void> {
  const clampedSlot = Math.max(1, Math.min(5, Math.floor(slotIndex)));
  const newHearts = client.hearts === clampedSlot ? clampedSlot - 1 : clampedSlot;
  const isMarkingService = newHearts > client.hearts;
  const nextLastVisit = isMarkingService ? getTodayLocalISO() : client.lastVisit;

  const path = `clients/${client.id}`;
  try {
    await updateDoc(doc(db, 'clients', client.id), {
      hearts: newHearts,
      lastVisit: nextLastVisit,
      adminProof,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function resetClientCard(clientId: string, adminProof: string): Promise<void> {
  const path = `clients/${clientId}`;
  try {
    await updateDoc(doc(db, 'clients', clientId), {
      hearts: 0,
      adminProof,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateClientInfo(
  clientId: string,
  updates: { name: string; phone: string; lastVisit: string },
  adminProof: string
): Promise<void> {
  const cleanName = updates.name.trim().slice(0, 80);
  const cleanPhone = updates.phone.trim().slice(0, 25);
  const digits = extractDigits(cleanPhone).slice(0, 20);
  const normalized = normalizeText(cleanName).slice(0, 80);
  const tokens = tokenizeName(cleanName);

  if (cleanName.length < 1) {
    throw new Error('El nombre no puede estar vacío.');
  }
  if (digits.length < 5) {
    throw new Error('Ingresa un número de WhatsApp válido (mínimo 5 dígitos).');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(updates.lastVisit)) {
    throw new Error('Fecha de última visita inválida.');
  }

  const path = `clients/${clientId}`;
  try {
    await updateDoc(doc(db, 'clients', clientId), {
      name: cleanName,
      nameNormalized: normalized,
      nameTokens: tokens.length > 0 ? tokens : [normalized],
      phone: cleanPhone,
      phoneDigits: digits,
      lastVisit: updates.lastVisit,
      adminProof,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteClient(clientId: string, adminProof: string): Promise<void> {
  const path = `clients/${clientId}`;
  const ref = doc(db, 'clients', clientId);

  try {
    await updateDoc(ref, {
      markedForDeletion: true,
      adminProof,
      updatedAt: serverTimestamp(),
    });
    await deleteDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
