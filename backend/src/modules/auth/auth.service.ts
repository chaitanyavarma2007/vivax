import { v4 as uuidv4 } from 'uuid';
import { env } from '../../config/env';
import { prisma } from '../../config/prisma';
import { auditRepository } from '../../repositories/audit.repository';
import { userRepository } from '../../repositories/user.repository';
import { ApiError } from '../../utils/ApiError';
import { verifyPassword } from '../../utils/password';
import {
  generateCsrfToken,
  hashToken,
  parseDurationToMs,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from '../../utils/token';

export class AuthService {
  async login(email: string, password: string, ipAddress?: string) {
    const user = await userRepository.findByEmail(email);

    if (!user) {
      await auditRepository.create({
        action: 'AUTH_LOGIN_FAILED',
        entityType: 'User',
        metadata: { email: email.toLowerCase(), reason: 'USER_NOT_FOUND', ipAddress },
      });
      throw ApiError.unauthorized('Invalid email or password', 'INVALID_CREDENTIALS');
    }

    if (!user.isActive) {
      await auditRepository.create({
        userId: user.id,
        action: 'AUTH_LOGIN_FAILED',
        entityType: 'User',
        entityId: user.id,
        metadata: { reason: 'ACCOUNT_INACTIVE', ipAddress },
      });
      throw ApiError.forbidden('Account is deactivated. Contact your administrator.', 'ACCOUNT_INACTIVE');
    }

    const valid = await verifyPassword(password, user.passwordHash);
    if (!valid) {
      await auditRepository.create({
        userId: user.id,
        action: 'AUTH_LOGIN_FAILED',
        entityType: 'User',
        entityId: user.id,
        metadata: { reason: 'INVALID_PASSWORD', ipAddress },
      });
      throw ApiError.unauthorized('Invalid email or password', 'INVALID_CREDENTIALS');
    }

    const tokenId = uuidv4();
    const accessToken = signAccessToken({
      sub: user.id,
      email: user.email,
      role: user.role,
    });
    const refreshToken = signRefreshToken(user.id, tokenId);
    const csrfToken = generateCsrfToken();

    const expiresAt = new Date(Date.now() + parseDurationToMs(env.JWT_REFRESH_EXPIRES_IN));

    await userRepository.createRefreshToken({
      id: tokenId,
      userId: user.id,
      tokenHash: hashToken(refreshToken),
      expiresAt,
    });

    await auditRepository.create({
      userId: user.id,
      action: 'AUTH_LOGIN_SUCCESS',
      entityType: 'User',
      entityId: user.id,
      metadata: { role: user.role, ipAddress },
    });

    return {
      accessToken,
      refreshToken,
      csrfToken,
      refreshExpiresAt: expiresAt,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        isActive: user.isActive,
        department: user.department,
      },
    };
  }

  async refresh(rawRefreshToken: string) {
    try {
      verifyRefreshToken(rawRefreshToken);
    } catch {
      throw ApiError.unauthorized('Invalid or expired refresh token', 'INVALID_REFRESH_TOKEN');
    }

    const tokenHash = hashToken(rawRefreshToken);
    const stored = await userRepository.findRefreshTokenByHash(tokenHash);

    if (!stored) {
      throw ApiError.unauthorized('Refresh token session not found', 'INVALID_REFRESH_TOKEN');
    }

    // Reuse detection: if a previously revoked token is replayed, revoke all tokens for this user
    if (stored.revokedAt !== null) {
      await userRepository.revokeAllUserRefreshTokens(stored.userId);
      await auditRepository.create({
        userId: stored.userId,
        action: 'AUTH_REFRESH_TOKEN_REUSE_DETECTED',
        entityType: 'RefreshToken',
        entityId: stored.id,
      });
      throw ApiError.unauthorized(
        'Refresh token reuse detected. All sessions have been revoked.',
        'TOKEN_REUSE_DETECTED'
      );
    }

    if (stored.expiresAt <= new Date()) {
      throw ApiError.unauthorized('Refresh token has expired', 'REFRESH_TOKEN_EXPIRED');
    }

    if (!stored.user.isActive) {
      throw ApiError.forbidden('Account is deactivated', 'ACCOUNT_INACTIVE');
    }

    const newTokenId = uuidv4();
    const newAccessToken = signAccessToken({
      sub: stored.user.id,
      email: stored.user.email,
      role: stored.user.role,
    });
    const newRefreshToken = signRefreshToken(stored.user.id, newTokenId);
    const newCsrfToken = generateCsrfToken();
    const expiresAt = new Date(Date.now() + parseDurationToMs(env.JWT_REFRESH_EXPIRES_IN));

    await prisma.$transaction(async (tx) => {
      await userRepository.revokeRefreshToken(stored.id, tx);
      await tx.refreshToken.create({
        data: {
          id: newTokenId,
          userId: stored.user.id,
          tokenHash: hashToken(newRefreshToken),
          expiresAt,
        },
      });
    });

    return {
      accessToken: newAccessToken,
      refreshToken: newRefreshToken,
      csrfToken: newCsrfToken,
      refreshExpiresAt: expiresAt,
      user: stored.user,
    };
  }

  async logout(rawRefreshToken?: string, userId?: string) {
    let resolvedUserId = userId;
    if (rawRefreshToken) {
      const tokenHash = hashToken(rawRefreshToken);
      const stored = await userRepository.findRefreshTokenByHash(tokenHash);
      if (stored && !stored.revokedAt) {
        await userRepository.revokeRefreshToken(stored.id);
        resolvedUserId = stored.userId;
      }
    }

    if (resolvedUserId) {
      await auditRepository.create({
        userId: resolvedUserId,
        action: 'AUTH_LOGOUT',
        entityType: 'User',
        entityId: resolvedUserId,
      });
    }
  }

  async getCurrentUser(userId: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        departmentId: true,
        department: { select: { id: true, name: true, code: true } },
        facultyAssignments: {
          include: { subject: { select: { id: true, name: true, code: true } } },
        },
        enrollments: {
          include: { subject: { select: { id: true, name: true, code: true } } },
        },
        createdAt: true,
      },
    });
    if (!user) {
      throw ApiError.notFound('User not found', 'USER_NOT_FOUND');
    }
    return user;
  }
}

export const authService = new AuthService();
