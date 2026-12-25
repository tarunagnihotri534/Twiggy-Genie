import jwt from 'jsonwebtoken';

const getJwtSecret = (): string => {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('JWT_SECRET must be set in production');
    }
    return 'dev-only-insecure-secret-change-me';
  }
  return secret;
};

export interface TokenPayload {
  userId: string;
}

export function signUserToken(userId: string): string {
  return jwt.sign({ userId }, getJwtSecret(), { expiresIn: '7d' });
}

export function verifyUserToken(token: string): TokenPayload {
  const decoded = jwt.verify(token, getJwtSecret());
  if (typeof decoded !== 'object' || decoded === null || !('userId' in decoded)) {
    throw new Error('Invalid token payload');
  }
  return { userId: String(decoded.userId) };
}

export interface StreamTokenPayload {
  userId: string;
  orderId: string;
}

export function signStreamToken(userId: string, orderId: string): string {
  return jwt.sign({ userId, orderId, purpose: 'order_stream' }, getJwtSecret(), {
    expiresIn: '15m',
  });
}

export function verifyStreamToken(token: string): StreamTokenPayload {
  const decoded = jwt.verify(token, getJwtSecret());
  if (
    typeof decoded !== 'object' ||
    decoded === null ||
    !('userId' in decoded) ||
    !('orderId' in decoded) ||
    (decoded as Record<string, unknown>).purpose !== 'order_stream'
  ) {
    throw new Error('Invalid stream token payload');
  }
  return {
    userId: String((decoded as Record<string, unknown>).userId),
    orderId: String((decoded as Record<string, unknown>).orderId),
  };
}
