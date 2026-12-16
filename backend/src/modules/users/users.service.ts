import { Role } from '@prisma/client';
import { auditRepository } from '../../repositories/audit.repository';
import { userRepository } from '../../repositories/user.repository';
import { ApiError } from '../../utils/ApiError';
import { hashPassword } from '../../utils/password';

export class UsersService {
  async listUsers(params: {
    page: number;
    limit: number;
    role?: Role;
    isActive?: boolean;
    departmentId?: string;
    search?: string;
  }) {
    return userRepository.findMany(params);
  }

  async getUserById(targetId: string, actor: { id: string; role: Role }) {
    if (actor.role !== Role.ADMINISTRATOR && actor.id !== targetId) {
      throw ApiError.forbidden('You may only view your own user profile', 'FORBIDDEN_USER_ACCESS');
    }
    const user = await userRepository.findById(targetId);
    if (!user) {
      throw ApiError.notFound('User not found', 'USER_NOT_FOUND');
    }
    return user;
  }

  async createUser(
    data: {
      name: string;
      email: string;
      password: string;
      role: Role;
      departmentId?: string | null;
      isActive?: boolean;
    },
    actorId: string
  ) {
    const existing = await userRepository.findByEmail(data.email);
    if (existing) {
      throw ApiError.conflict('Email is already registered', 'EMAIL_ALREADY_EXISTS');
    }

    const passwordHash = await hashPassword(data.password);
    const created = await userRepository.create({
      name: data.name,
      email: data.email,
      passwordHash,
      role: data.role,
      departmentId: data.departmentId,
      isActive: data.isActive,
    });

    await auditRepository.create({
      userId: actorId,
      action: 'USER_CREATED',
      entityType: 'User',
      entityId: created.id,
      metadata: { role: created.role, email: created.email },
    });

    return created;
  }

  async updateUser(
    targetId: string,
    data: {
      name?: string;
      email?: string;
      password?: string;
      role?: Role;
      departmentId?: string | null;
      isActive?: boolean;
    },
    actorId: string
  ) {
    const existing = await userRepository.findById(targetId);
    if (!existing) {
      throw ApiError.notFound('User not found', 'USER_NOT_FOUND');
    }

    if (data.email && data.email.toLowerCase() !== existing.email.toLowerCase()) {
      const emailOwner = await userRepository.findByEmail(data.email);
      if (emailOwner) {
        throw ApiError.conflict('Email is already in use', 'EMAIL_ALREADY_EXISTS');
      }
    }

    const passwordHash = data.password ? await hashPassword(data.password) : undefined;
    const updated = await userRepository.update(targetId, {
      name: data.name,
      email: data.email,
      passwordHash,
      role: data.role,
      departmentId: data.departmentId,
      isActive: data.isActive,
    });

    if (data.isActive === false && existing.isActive) {
      await userRepository.revokeAllUserRefreshTokens(targetId);
      await auditRepository.create({
        userId: actorId,
        action: 'USER_DEACTIVATED',
        entityType: 'User',
        entityId: targetId,
      });
    } else if (data.isActive === true && !existing.isActive) {
      await auditRepository.create({
        userId: actorId,
        action: 'USER_ACTIVATED',
        entityType: 'User',
        entityId: targetId,
      });
    } else {
      await auditRepository.create({
        userId: actorId,
        action: 'USER_UPDATED',
        entityType: 'User',
        entityId: targetId,
        metadata: {
          updatedFields: Object.keys(data).filter((k) => k !== 'password'),
        },
      });
    }

    return updated;
  }
}

export const usersService = new UsersService();
