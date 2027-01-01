/**
 * Real client-side security utilities for ProDialer:
 * - AES-256-GCM + PBKDF2 encrypted backup export/import (Web Crypto API)
 * - Sensitive data redaction for diagnostic logs
 * - Platform biometric (WebAuthn) capability check, enrollment & unlock
 */

const BIOMETRIC_CRED_KEY = 'prodialer_biometric_cred_id_v1';
const ENCRYPTED_BACKUP_MAGIC = 'PRODIALER_AES_GCM_V1';

export interface EncryptedBackupEnvelope {
  magic: typeof ENCRYPTED_BACKUP_MAGIC;
  salt: string;
  iv: string;
  iterations: number;
  ciphertext: string;
  exportedAt: string;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function deriveKey(
  passphrase: string,
  salt: Uint8Array,
  iterations: number
): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const baseKey = await window.crypto.subtle.importKey(
    'raw',
    enc.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return window.crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptBackupPayload(
  payload: unknown,
  passphrase: string
): Promise<EncryptedBackupEnvelope> {
  if (!window.crypto?.subtle) {
    throw new Error('Web Crypto encryption is unavailable in this browser.');
  }
  const iterations = 120000;
  const salt = window.crypto.getRandomValues(new Uint8Array(16));
  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(passphrase, salt, iterations);
  const plainBytes = new TextEncoder().encode(JSON.stringify(payload));
  const cipherBuffer = await window.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    plainBytes
  );
  return {
    magic: ENCRYPTED_BACKUP_MAGIC,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    iterations,
    ciphertext: bytesToBase64(new Uint8Array(cipherBuffer)),
    exportedAt: new Date().toISOString(),
  };
}

export function isEncryptedBackupEnvelope(data: unknown): data is EncryptedBackupEnvelope {
  if (!data || typeof data !== 'object') return false;
  const obj = data as Partial<EncryptedBackupEnvelope>;
  return (
    obj.magic === ENCRYPTED_BACKUP_MAGIC &&
    typeof obj.salt === 'string' &&
    typeof obj.iv === 'string' &&
    typeof obj.ciphertext === 'string' &&
    typeof obj.iterations === 'number'
  );
}

export async function decryptBackupEnvelope<T = unknown>(
  envelope: EncryptedBackupEnvelope,
  passphrase: string
): Promise<T> {
  if (!window.crypto?.subtle) {
    throw new Error('Web Crypto decryption is unavailable in this browser.');
  }
  const salt = base64ToBytes(envelope.salt);
  const iv = base64ToBytes(envelope.iv);
  const ciphertext = base64ToBytes(envelope.ciphertext);
  const key = await deriveKey(passphrase, salt, envelope.iterations);
  const plainBuffer = await window.crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    ciphertext as BufferSource
  );
  return JSON.parse(new TextDecoder().decode(plainBuffer)) as T;
}

export function redactLogText(input: string, shouldRedact: boolean): string {
  if (!shouldRedact || !input) return input;
  // Redact phone numbers (7+ digits) and SIP user@host credentials
  return input
    .replace(/\b(\+?\d{2,4})[\d\s-]{4,}(\d{2})\b/g, '$1****$2')
    .replace(/([a-zA-Z0-9._-]{2})[a-zA-Z0-9._-]*@([a-zA-Z0-9.-]+)/g, '$1***@$2')
    .replace(/(password|pass|pwd|secret)=([^\s&;]+)/gi, '$1=***');
}

export async function isBiometricAvailable(): Promise<boolean> {
  if (
    typeof window === 'undefined' ||
    !window.PublicKeyCredential ||
    typeof window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable !== 'function'
  ) {
    return false;
  }
  try {
    return await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

export function hasEnrolledBiometric(): boolean {
  try {
    return Boolean(window.localStorage.getItem(BIOMETRIC_CRED_KEY));
  } catch {
    return false;
  }
}

export function clearBiometricCredential(): void {
  try {
    window.localStorage.removeItem(BIOMETRIC_CRED_KEY);
  } catch {
    // Ignore storage errors
  }
}

export async function enrollBiometricLock(): Promise<boolean> {
  const available = await isBiometricAvailable();
  if (!available || !navigator.credentials?.create) return false;
  try {
    const challenge = window.crypto.getRandomValues(new Uint8Array(32));
    const userId = window.crypto.getRandomValues(new Uint8Array(16));
    const cred = (await navigator.credentials.create({
      publicKey: {
        challenge,
        rp: { name: 'ProDialer' },
        user: {
          id: userId,
          name: 'prodialer-owner',
          displayName: 'ProDialer Owner',
        },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 },
          { type: 'public-key', alg: -257 },
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
          residentKey: 'preferred',
        },
        timeout: 60000,
      },
    })) as PublicKeyCredential | null;
    if (!cred?.rawId) return false;
    window.localStorage.setItem(
      BIOMETRIC_CRED_KEY,
      bytesToBase64(new Uint8Array(cred.rawId))
    );
    return true;
  } catch {
    return false;
  }
}

export async function verifyBiometricUnlock(): Promise<boolean> {
  const saved = (() => {
    try {
      return window.localStorage.getItem(BIOMETRIC_CRED_KEY);
    } catch {
      return null;
    }
  })();
  if (!saved || !navigator.credentials?.get) return false;
  try {
    const challenge = window.crypto.getRandomValues(new Uint8Array(32));
    const idBytes = base64ToBytes(saved);
    const assertion = await navigator.credentials.get({
      publicKey: {
        challenge,
        allowCredentials: [
          {
            type: 'public-key',
            id: idBytes as BufferSource,
            transports: ['internal'],
          },
        ],
        userVerification: 'required',
        timeout: 60000,
      },
    });
    return Boolean(assertion);
  } catch {
    return false;
  }
}
