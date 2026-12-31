-- La copia de los datos de demostración que usa cada visita
CREATE TABLE "demo" (
    "id" UUID NOT NULL,
    "caduca_en" TIMESTAMPTZ NOT NULL,
    "creado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "demo_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "demo_caduca_en_idx" ON "demo"("caduca_en");

ALTER TABLE "usuario" ADD COLUMN "demo_id" UUID;
CREATE INDEX "usuario_demo_id_idx" ON "usuario"("demo_id");
ALTER TABLE "usuario" ADD CONSTRAINT "usuario_demo_id_fkey" FOREIGN KEY ("demo_id") REFERENCES "demo"("id") ON DELETE SET NULL ON UPDATE CASCADE;
