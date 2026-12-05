import { connect } from 'imap-simple';

interface CachedUnreadEntry {
  count: number;
  updatedAt: number;
  inFlight: Promise<number> | null;
}

const unreadCacheByAccount = new Map<string, CachedUnreadEntry>();
const FRESH_TTL_MS = 25_000;

async function fetchImapUnreadCount(config: any): Promise<number> {
  let connection: any = null;
  try {
    connection = await connect({
      imap: {
        user: config.username,
        password: config.password,
        host: config.host,
        port: config.port,
        tls: config.tls,
        tlsOptions: { rejectUnauthorized: false },
        authTimeout: 5000,
        connTimeout: 5000,
      }
    });

    await connection.openBox('INBOX');
    // UID-only search avoids downloading full headers & MIME structures of all unseen messages
    const messages = await connection.search(['UNSEEN'], { bodies: [], struct: false });
    return Array.isArray(messages) ? messages.length : 0;
  } catch {
    // Silenced IMAP errors to keep Docker logs clean
    return 0;
  } finally {
    if (connection) {
      try {
        connection.end();
      } catch {
        // Ignore close errors
      }
    }
  }
}

export async function getUnreadCount(config: any): Promise<number> {
  const accountKey = `${config?.host || ''}:${config?.port || ''}:${config?.username || ''}`;
  const now = Date.now();
  const existing = unreadCacheByAccount.get(accountKey);

  if (existing && now - existing.updatedAt < FRESH_TTL_MS) {
    return existing.count;
  }

  if (existing?.inFlight) {
    // If we already have a recent value, return immediately while background poll finishes
    if (existing.updatedAt > 0) {
      return existing.count;
    }
    return existing.inFlight;
  }

  const refreshPromise = fetchImapUnreadCount(config).then((count) => {
    unreadCacheByAccount.set(accountKey, {
      count,
      updatedAt: Date.now(),
      inFlight: null,
    });
    return count;
  }).catch(() => {
    const prev = unreadCacheByAccount.get(accountKey);
    if (prev) prev.inFlight = null;
    return prev?.count ?? 0;
  });

  if (existing && existing.updatedAt > 0) {
    existing.inFlight = refreshPromise;
    return existing.count;
  }

  unreadCacheByAccount.set(accountKey, {
    count: 0,
    updatedAt: 0,
    inFlight: refreshPromise,
  });

  return refreshPromise;
}
