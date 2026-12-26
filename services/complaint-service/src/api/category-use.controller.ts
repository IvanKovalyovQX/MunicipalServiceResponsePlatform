import type { CategoryUse } from '@msrp/contracts/internal';
import { parseUuid } from '@msrp/service-kit';
import { Controller, Get, Header, Inject, Param } from '@nestjs/common';
import type { CategoryUseStore } from '../application/category-use.ts';
import { Access } from './access.ts';
import { answer } from './answer.ts';

export const CATEGORY_USE = Symbol('CATEGORY_USE');

/** The call of catalog-service. api-gateway never routes `/internal`. */
@Controller('internal/categories')
export class CategoryUseController {
  constructor(@Inject(CATEGORY_USE) private readonly store: CategoryUseStore) {}

  @Get(':id/complaints')
  @Header('Cache-Control', 'no-store')
  @Access('catalog')
  async complaints(@Param('id') id: string): Promise<CategoryUse> {
    const categoryId = parseUuid('id', id);
    return { hasComplaints: await answer(this.store.hasComplaints(categoryId)) };
  }
}
