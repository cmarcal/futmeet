import type { Context } from 'hono';
import type { FlagService } from '@modules/flags/service/index.js';

export class FlagController {
  constructor(private readonly service: FlagService) {}

  getFlags = async (c: Context): Promise<Response> => c.json(await this.service.getFlags());
}
