import { Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { Cifrado } from '../cifrado/cifrado.ts';
import { type Modelos, traductor } from '../cifrado/extension.ts';
import { config } from '../config.ts';
import { PrismaClient, type Prisma } from '../generado/client.ts';

export type Tx = Prisma.TransactionClient;

/** Todo pasa por el cifrado, también dentro de una transacción. */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor(private readonly cifrado: Cifrado) {
    // Sin «minimal», un error de validación escribiría los datos en el registro
    super({ adapter: new PrismaPg({ connectionString: config.databaseUrl }), errorFormat: 'minimal' });
    const t = traductor(cifrado, (this as unknown as { _runtimeDataModel: Modelos })._runtimeDataModel);
    return this.$extends({
      query: {
        $allModels: {
          $allOperations: async ({ model, args, query }) => t.resultado(model, await query(t.partes(model, (args ?? {}) as Record<string, unknown>) as typeof args)),
        },
      },
    }) as unknown as this;
  }
  async onModuleInit() {
    await this.cifrado.preparar(this);
  }
  async onModuleDestroy() {
    await this.$disconnect();
  }
}
