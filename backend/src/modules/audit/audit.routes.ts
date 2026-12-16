import { Role } from '@prisma/client';
import { Request, Response, Router } from 'express';
import { z } from 'zod';
import { authenticate, authorizeRoles } from '../../middleware/auth.middleware';
import { validate } from '../../middleware/validate.middleware';
import { auditRepository } from '../../repositories/audit.repository';
import { buildPaginationMeta, sendSuccess } from '../../utils/ApiResponse';
import { asyncHandler } from '../../utils/asyncHandler';

const auditQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  userId: z.string().uuid().optional(),
  action: z.string().trim().max(100).optional(),
  entityType: z.string().trim().max(100).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
});

const router = Router();
router.use(authenticate, authorizeRoles(Role.ADMINISTRATOR));

router.get(
  '/',
  validate({ query: auditQuerySchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const query = req.query as unknown as {
      page: number;
      limit: number;
      userId?: string;
      action?: string;
      entityType?: string;
      from?: Date;
      to?: Date;
    };
    const { items, total } = await auditRepository.findMany(query);
    return sendSuccess(res, items, 200, undefined, buildPaginationMeta(query.page, query.limit, total));
  })
);

export default router;
