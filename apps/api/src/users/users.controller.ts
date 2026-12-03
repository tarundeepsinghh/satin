import { Body, ConflictException, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { userCreateSchema, userUpdateSchema } from '@satin/shared';
import { asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { AuthService } from '../auth/auth.service.js';
import { hashPassword } from '../auth/password.js';
import { CurrentUser, Roles, type SessionUser } from '../common/auth.js';
import { type Db, found } from '../common/util.js';
import { adminUsers } from '../db/schema.js';

const publicFields = {
  id: adminUsers.id,
  name: adminUsers.name,
  email: adminUsers.email,
  role: adminUsers.role,
  active: adminUsers.active,
  lastLoginAt: adminUsers.lastLoginAt,
  createdAt: adminUsers.createdAt,
};

/** Team management: only the owner can add, change or disable admins. */
@Roles('OWNER')
@Controller('users')
export class UsersController {
  constructor(@InjectDrizzle() private readonly db: Db, private readonly auth: AuthService) {}

  @Get()
  list() {
    return this.db.select(publicFields).from(adminUsers).orderBy(asc(adminUsers.createdAt));
  }

  @Post()
  async create(@Body({ schema: userCreateSchema }) body: z.infer<typeof userCreateSchema>) {
    const [exists] = await this.db.select({ id: adminUsers.id }).from(adminUsers).where(eq(adminUsers.email, body.email));
    if (exists) throw new ConflictException('An admin with this email already exists');
    const [user] = await this.db
      .insert(adminUsers)
      .values({ name: body.name, email: body.email, role: body.role, passwordHash: await hashPassword(body.password) })
      .returning(publicFields);
    return user;
  }

  @Patch(':id')
  async update(@CurrentUser() me: SessionUser, @Param('id', { schema: z.uuid() }) id: string, @Body({ schema: userUpdateSchema }) body: z.infer<typeof userUpdateSchema>) {
    if (id === me.id && (body.active === false || body.role === 'STAFF')) throw new ConflictException('You cannot demote or disable yourself');
    const [user] = await this.db.update(adminUsers).set(body).where(eq(adminUsers.id, id)).returning(publicFields);
    if (body.active === false) await this.auth.endAllSessions(id);
    return found(user, 'Admin');
  }
}
