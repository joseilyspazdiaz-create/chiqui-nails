/**
 * Phase 0 Security Verification Cases for Chiqui_Nails Firestore Rules
 * Verifies that all "Dirty Dozen" adversarial payloads are denied by firestore.rules.
 */

export interface SecurityTestCase {
  id: number;
  name: string;
  operation: 'create' | 'update' | 'delete' | 'list';
  path: string;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: SecurityTestCase[] = [
  {
    id: 1,
    name: 'Ghost Field Injection (isVip)',
    operation: 'create',
    path: '/clients/client_1',
    payload: {
      name: 'Sofia',
      nameNormalized: 'sofia',
      nameTokens: ['sofia'],
      phone: '5512345678',
      phoneDigits: '5512345678',
      hearts: 1,
      lastVisit: '2026-11-29',
      markedForDeletion: false,
      adminProof: '21fa935f7256fe00d2cce21332b549258f01c00ef8ccb2416e8531af25536649',
      isVip: true,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Hearts Out of Bounds (High: 6)',
    operation: 'update',
    path: '/clients/client_1',
    payload: { hearts: 6 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Hearts Out of Bounds (Negative: -1)',
    operation: 'update',
    path: '/clients/client_1',
    payload: { hearts: -1 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Invalid Admin Proof Hash',
    operation: 'create',
    path: '/clients/client_2',
    payload: {
      name: 'Ana',
      adminProof: '0000000000000000000000000000000000000000000000000000000000000000',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Client-Forged Timestamp on Create',
    operation: 'create',
    path: '/clients/client_3',
    payload: { createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Immutable createdAt Mutation on Update',
    operation: 'update',
    path: '/clients/client_1',
    payload: { createdAt: 'request.time' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Malformed lastVisit Date Format',
    operation: 'update',
    path: '/clients/client_1',
    payload: { lastVisit: '29/11/2026' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Oversized Name / Resource Poisoning',
    operation: 'create',
    path: '/clients/client_4',
    payload: { name: 'A'.repeat(200) },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Unbounded nameTokens Array (> 8 items)',
    operation: 'create',
    path: '/clients/client_5',
    payload: { nameTokens: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'] },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Unauthorized Direct Delete without markedForDeletion',
    operation: 'delete',
    path: '/clients/client_1',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Unauthorized Passphrase Hijack without previousHash',
    operation: 'update',
    path: '/settings/security',
    payload: {
      passphraseHash: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      previousHash: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Unbounded Collection List (> 200)',
    operation: 'list',
    path: '/clients',
    expected: 'PERMISSION_DENIED',
  },
];
