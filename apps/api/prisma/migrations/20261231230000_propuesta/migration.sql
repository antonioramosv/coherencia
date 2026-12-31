BEGIN;
-- CreateEnum
CREATE TYPE "estado_oferta" AS ENUM ('PENDIENTE', 'CONFIRMADA', 'DESCARTADA');

-- CreateTable
CREATE TABLE "propuesta" (
    "id" UUID NOT NULL,
    "proceso_id" UUID NOT NULL,
    "inventario_version_id" UUID NOT NULL,
    "numero" INTEGER,
    "entrada" JSONB NOT NULL,
    "resultado" JSONB NOT NULL,
    "version_motor" TEXT NOT NULL,
    "optimo" BOOLEAN NOT NULL,
    "publicable" BOOLEAN NOT NULL,
    "ajustada_manualmente" BOOLEAN NOT NULL DEFAULT false,
    "motivo_ajuste" TEXT,
    "motivos_destino" JSONB NOT NULL DEFAULT '{}',
    "aportacion_pedida_en" TIMESTAMPTZ,
    "publicada_en" TIMESTAMPTZ,
    "publicada_por_id" UUID,
    "version" INTEGER NOT NULL DEFAULT 0,
    "creado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "propuesta_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "oferta_compartir" (
    "id" UUID NOT NULL,
    "inventario_version_id" UUID NOT NULL,
    "bien_id" UUID NOT NULL,
    "estado" "estado_oferta" NOT NULL DEFAULT 'PENDIENTE',
    "creado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "oferta_compartir_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "respuesta_compartir" (
    "oferta_id" UUID NOT NULL,
    "participante_id" UUID NOT NULL,
    "num" INTEGER NOT NULL,
    "den" INTEGER NOT NULL,
    "acepta" BOOLEAN,
    "respondido_por_id" UUID,
    "creado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "respuesta_compartir_pkey" PRIMARY KEY ("oferta_id","participante_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "propuesta_proceso_id_numero_key" ON "propuesta"("proceso_id", "numero");

-- CreateIndex
CREATE UNIQUE INDEX "oferta_compartir_inventario_version_id_bien_id_key" ON "oferta_compartir"("inventario_version_id", "bien_id");

-- AddForeignKey
ALTER TABLE "propuesta" ADD CONSTRAINT "propuesta_proceso_id_fkey" FOREIGN KEY ("proceso_id") REFERENCES "proceso"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "propuesta" ADD CONSTRAINT "propuesta_inventario_version_id_fkey" FOREIGN KEY ("inventario_version_id") REFERENCES "inventario_version"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "propuesta" ADD CONSTRAINT "propuesta_publicada_por_id_fkey" FOREIGN KEY ("publicada_por_id") REFERENCES "participante"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "oferta_compartir" ADD CONSTRAINT "oferta_compartir_inventario_version_id_fkey" FOREIGN KEY ("inventario_version_id") REFERENCES "inventario_version"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "oferta_compartir" ADD CONSTRAINT "oferta_compartir_bien_id_fkey" FOREIGN KEY ("bien_id") REFERENCES "bien"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "respuesta_compartir" ADD CONSTRAINT "respuesta_compartir_oferta_id_fkey" FOREIGN KEY ("oferta_id") REFERENCES "oferta_compartir"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "respuesta_compartir" ADD CONSTRAINT "respuesta_compartir_participante_id_fkey" FOREIGN KEY ("participante_id") REFERENCES "participante"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "respuesta_compartir" ADD CONSTRAINT "respuesta_compartir_respondido_por_id_fkey" FOREIGN KEY ("respondido_por_id") REFERENCES "participante"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Garantías
CREATE UNIQUE INDEX "un_borrador_por_proceso" ON "propuesta" ("proceso_id") WHERE "publicada_en" IS NULL;
ALTER TABLE "propuesta" ADD CONSTRAINT "publicada_completa" CHECK (
  ("publicada_en" IS NULL) = ("numero" IS NULL) AND ("publicada_en" IS NULL) = ("publicada_por_id" IS NULL)
);
ALTER TABLE "propuesta" ADD CONSTRAINT "publicada_valida" CHECK ("publicada_en" IS NULL OR ("publicable" AND (NOT "ajustada_manualmente" OR "motivo_ajuste" IS NOT NULL)));
ALTER TABLE "respuesta_compartir" ADD CONSTRAINT "parte_valida" CHECK ("num" > 0 AND "den" >= "num");
-- Lo publicado no cambia: cada corrección es una versión nueva
CREATE TRIGGER "propuesta_publicada_fija" BEFORE UPDATE OR DELETE ON "propuesta" FOR EACH ROW WHEN (OLD."publicada_en" IS NOT NULL) EXECUTE FUNCTION "historia_inmutable"();
CREATE TRIGGER "propuesta_no_truncar" BEFORE TRUNCATE ON "propuesta" FOR EACH STATEMENT EXECUTE FUNCTION "historia_inmutable"();
COMMIT;
