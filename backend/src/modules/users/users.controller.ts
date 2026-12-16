import { Request, Response } from 'express';
import { buildPaginationMeta, sendSuccess } from '../../utils/ApiResponse';
import { asyncHandler } from '../../utils/asyncHandler';
import { usersService } from './users.service';

export const listUsersController = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as {
    page: number;
    limit: number;
    role?: any;
    isActive?: boolean;
    departmentId?: string;
    search?: string;
  };
  const { items, total } = await usersService.listUsers(query);
  return sendSuccess(res, items, 200, undefined, buildPaginationMeta(query.page, query.limit, total));
});

export const getUserController = asyncHandler(async (req: Request, res: Response) => {
  const user = await usersService.getUserById(String(req.params.id), req.user!);
  return sendSuccess(res, user);
});

export const createUserController = asyncHandler(async (req: Request, res: Response) => {
  const user = await usersService.createUser(req.body, req.user!.id);
  return sendSuccess(res, user, 201, 'User created successfully');
});

export const updateUserController = asyncHandler(async (req: Request, res: Response) => {
  const user = await usersService.updateUser(String(req.params.id), req.body, req.user!.id);
  return sendSuccess(res, user, 200, 'User updated successfully');
});
