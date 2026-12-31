-- Condiciones del testamento, donaciones y preferencias

BEGIN;
-- CreateEnum
CREATE TYPE "tipo_condicion" AS ENUM ('BIEN_PARA', 'BIEN_NO_PARA', 'JUNTOS', 'NO_VENDER', 'USUFRUCTO', 'DONACION');

-- CreateEnum
CREATE TYPE "nivel" AS ENUM ('MUCHO', 'GUSTARIA', 'IGUAL', 'NO');

-- CreateEnum
CREATE TYPE "destino_sin_interes" AS ENUM ('VENDER', 'DONAR', 'ASIGNAR');

-- AlterTable
ALTER TABLE "bien" ADD COLUMN     "gravamen_cent" BIGINT NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "participante" ADD COLUMN     "interes_propio" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "condicion" (
    "id" UUID NOT NULL,
    "proceso_id" UUID NOT NULL,
    "herencia_id" UUID NOT NULL,
    "tipo" "tipo_condicion" NOT NULL,
    "participante_id" UUID,
    "aparte" BOOLEAN,
    "paga_carga" BOOLEAN NOT NULL DEFAULT false,
    "importe_cent" BIGINT,
    "dispensa" BOOLEAN,
    "dos_donantes" BOOLEAN NOT NULL DEFAULT false,
    "otra_herencia_id" UUID,
    "titular" TEXT,
    "clausula" TEXT NOT NULL,
    "introducida_por_id" UUID NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 0,
    "creado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "condicion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "condicion_bien" (
    "condicion_id" UUID NOT NULL,
    "bien_id" UUID NOT NULL,

    CONSTRAINT "condicion_bien_pkey" PRIMARY KEY ("condicion_id","bien_id")
);

-- CreateTable
CREATE TABLE "envio_preferencias" (
    "id" UUID NOT NULL,
    "participante_id" UUID NOT NULL,
    "inventario_version_id" UUID NOT NULL,
    "aportacion_max_cent" BIGINT NOT NULL DEFAULT 0,
    "enviado_en" TIMESTAMPTZ,
    "version" INTEGER NOT NULL DEFAULT 0,
    "creado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "envio_preferencias_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "preferencia" (
    "id" UUID NOT NULL,
    "envio_id" UUID NOT NULL,
    "bien_id" UUID NOT NULL,
    "nivel" "nivel" NOT NULL,
    "puntos" INTEGER NOT NULL,
    "aceptaria_compartir" BOOLEAN NOT NULL DEFAULT false,
    "motivo" TEXT,
    "motivo_compartido" BOOLEAN NOT NULL DEFAULT false,
    "creado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "preferencia_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "recordatorio" (
    "id" UUID NOT NULL,
    "participante_id" UUID NOT NULL,
    "inventario_version_id" UUID NOT NULL,
    "creado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "recordatorio_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "decision_bien" (
    "id" UUID NOT NULL,
    "inventario_version_id" UUID NOT NULL,
    "bien_id" UUID NOT NULL,
    "destino" "destino_sin_interes" NOT NULL,
    "participante_id" UUID,
    "motivo" TEXT NOT NULL,
    "decidido_por_id" UUID NOT NULL,
    "creado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "decision_bien_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "condicion_proceso_id_idx" ON "condicion"("proceso_id");

-- CreateIndex
CREATE INDEX "condicion_bien_bien_id_idx" ON "condicion_bien"("bien_id");

-- CreateIndex
CREATE UNIQUE INDEX "envio_preferencias_participante_id_inventario_version_id_key" ON "envio_preferencias"("participante_id", "inventario_version_id");

-- CreateIndex
CREATE UNIQUE INDEX "preferencia_envio_id_bien_id_key" ON "preferencia"("envio_id", "bien_id");

-- CreateIndex
CREATE INDEX "recordatorio_inventario_version_id_participante_id_idx" ON "recordatorio"("inventario_version_id", "participante_id");

-- CreateIndex
CREATE UNIQUE INDEX "decision_bien_inventario_version_id_bien_id_key" ON "decision_bien"("inventario_version_id", "bien_id");

-- AddForeignKey
ALTER TABLE "condicion" ADD CONSTRAINT "condicion_proceso_id_fkey" FOREIGN KEY ("proceso_id") REFERENCES "proceso"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "condicion" ADD CONSTRAINT "condicion_herencia_id_fkey" FOREIGN KEY ("herencia_id") REFERENCES "herencia"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "condicion" ADD CONSTRAINT "condicion_participante_id_fkey" FOREIGN KEY ("participante_id") REFERENCES "participante"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "condicion" ADD CONSTRAINT "condicion_otra_herencia_id_fkey" FOREIGN KEY ("otra_herencia_id") REFERENCES "herencia"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "condicion" ADD CONSTRAINT "condicion_introducida_por_id_fkey" FOREIGN KEY ("introducida_por_id") REFERENCES "participante"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "condicion_bien" ADD CONSTRAINT "condicion_bien_condicion_id_fkey" FOREIGN KEY ("condicion_id") REFERENCES "condicion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "condicion_bien" ADD CONSTRAINT "condicion_bien_bien_id_fkey" FOREIGN KEY ("bien_id") REFERENCES "bien"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "envio_preferencias" ADD CONSTRAINT "envio_preferencias_participante_id_fkey" FOREIGN KEY ("participante_id") REFERENCES "participante"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "envio_preferencias" ADD CONSTRAINT "envio_preferencias_inventario_version_id_fkey" FOREIGN KEY ("inventario_version_id") REFERENCES "inventario_version"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "preferencia" ADD CONSTRAINT "preferencia_envio_id_fkey" FOREIGN KEY ("envio_id") REFERENCES "envio_preferencias"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "preferencia" ADD CONSTRAINT "preferencia_bien_id_fkey" FOREIGN KEY ("bien_id") REFERENCES "bien"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recordatorio" ADD CONSTRAINT "recordatorio_participante_id_fkey" FOREIGN KEY ("participante_id") REFERENCES "participante"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recordatorio" ADD CONSTRAINT "recordatorio_inventario_version_id_fkey" FOREIGN KEY ("inventario_version_id") REFERENCES "inventario_version"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "decision_bien" ADD CONSTRAINT "decision_bien_inventario_version_id_fkey" FOREIGN KEY ("inventario_version_id") REFERENCES "inventario_version"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "decision_bien" ADD CONSTRAINT "decision_bien_bien_id_fkey" FOREIGN KEY ("bien_id") REFERENCES "bien"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "decision_bien" ADD CONSTRAINT "decision_bien_participante_id_fkey" FOREIGN KEY ("participante_id") REFERENCES "participante"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "decision_bien" ADD CONSTRAINT "decision_bien_decidido_por_id_fkey" FOREIGN KEY ("decidido_por_id") REFERENCES "participante"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Garantías
ALTER TABLE "bien" ADD CONSTRAINT "gravamen_positivo" CHECK ("gravamen_cent" >= 0);
ALTER TABLE "condicion" ADD CONSTRAINT "condicion_completa" CHECK (
  (("tipo" IN ('BIEN_PARA', 'BIEN_NO_PARA', 'DONACION')) = ("participante_id" IS NOT NULL))
  AND (("tipo" = 'BIEN_PARA') = ("aparte" IS NOT NULL))
  AND (("tipo" = 'DONACION') = ("importe_cent" IS NOT NULL))
  AND (("tipo" = 'DONACION') = ("dispensa" IS NOT NULL))
  AND (("tipo" = 'USUFRUCTO') = ("titular" IS NOT NULL))
  AND (NOT "paga_carga" OR "aparte")
  AND ("otra_herencia_id" IS NULL OR ("dos_donantes" AND "otra_herencia_id" <> "herencia_id"))
  AND (NOT "dos_donantes" OR "tipo" = 'DONACION')
);
ALTER TABLE "envio_preferencias" ADD CONSTRAINT "aportacion_positiva" CHECK ("aportacion_max_cent" >= 0);
ALTER TABLE "preferencia" ADD CONSTRAINT "puntos_validos" CHECK ("puntos" BETWEEN 0 AND 100 AND ("puntos" = 0 OR "nivel" IN ('MUCHO', 'GUSTARIA')));
ALTER TABLE "preferencia" ADD CONSTRAINT "compartir_lo_que_se_quiere" CHECK (NOT "aceptaria_compartir" OR "nivel" IN ('MUCHO', 'GUSTARIA'));
ALTER TABLE "decision_bien" ADD CONSTRAINT "asignado_a_alguien" CHECK (("destino" = 'ASIGNAR') = ("participante_id" IS NOT NULL));
COMMIT;
