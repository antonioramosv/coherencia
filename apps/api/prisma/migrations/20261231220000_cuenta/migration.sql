-- Cuenta de usuario: sesiones que se renuevan, cambio de correo, eliminación y relevo de la coordinación
-- CreateEnum
CREATE TYPE "tipo_confirmacion" AS ENUM ('CORREO', 'ELIMINAR');
-- AlterTable
ALTER TABLE "participante" ADD COLUMN     "coordina_desde" TIMESTAMPTZ;
-- AlterTable
ALTER TABLE "proceso" ADD COLUMN     "relevo_id" UUID;
-- AlterTable
ALTER TABLE "sesion" ADD COLUMN     "dispositivo" TEXT,
ADD COLUMN     "recordar" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "usada_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;
-- CreateTable
CREATE TABLE "confirmacion" (
    "id" UUID NOT NULL,
    "usuario_id" UUID NOT NULL,
    "tipo" "tipo_confirmacion" NOT NULL,
    "hash" TEXT NOT NULL,
    "caduca_en" TIMESTAMPTZ NOT NULL,
    "usada_en" TIMESTAMPTZ,
    "email_nuevo" TEXT,
    "email_anterior" TEXT,
    "hash_anular" TEXT,
    "anulable_hasta" TIMESTAMPTZ,
    "creado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ NOT NULL,
    CONSTRAINT "confirmacion_pkey" PRIMARY KEY ("id")
);
-- CreateIndex
CREATE UNIQUE INDEX "confirmacion_hash_key" ON "confirmacion"("hash");
-- CreateIndex
CREATE UNIQUE INDEX "confirmacion_hash_anular_key" ON "confirmacion"("hash_anular");
-- CreateIndex
CREATE INDEX "confirmacion_usuario_id_idx" ON "confirmacion"("usuario_id");
-- CreateIndex
CREATE UNIQUE INDEX "proceso_relevo_id_key" ON "proceso"("relevo_id");
-- AddForeignKey
ALTER TABLE "confirmacion" ADD CONSTRAINT "confirmacion_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "proceso" ADD CONSTRAINT "proceso_relevo_id_fkey" FOREIGN KEY ("relevo_id") REFERENCES "participante"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- El registro y las alegaciones siguen sin poder borrarse, salvo al eliminar el proceso entero.
-- BorradoService lo indica con `coherencia.borrar_proceso`, que solo dura su transacción.
CREATE FUNCTION "se_borra_su_proceso"(fila jsonb) RETURNS boolean LANGUAGE plpgsql STABLE AS $$
DECLARE
  borrado text := nullif(current_setting('coherencia.borrar_proceso', true), '');
  suya uuid := (fila->>'alegacion_id')::uuid;
BEGIN
  IF borrado IS NULL THEN RETURN false; END IF;
  IF fila ? 'proceso_id' THEN RETURN fila->>'proceso_id' = borrado; END IF;
  IF fila ? 'acuerdo_id' AND suya IS NULL THEN
    SELECT "alegacion_id" INTO suya FROM "acuerdo" WHERE "id" = (fila->>'acuerdo_id')::uuid;
  END IF;
  RETURN EXISTS (SELECT 1 FROM "alegacion" WHERE "id" = suya AND "proceso_id"::text = borrado);
END $$;

CREATE OR REPLACE FUNCTION "evento_solo_insercion"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' AND "se_borra_su_proceso"(to_jsonb(OLD)) THEN RETURN OLD; END IF;
  RAISE EXCEPTION 'La tabla evento solo admite inserciones';
END $$;

CREATE OR REPLACE FUNCTION "historia_inmutable"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' AND "se_borra_su_proceso"(to_jsonb(OLD)) THEN RETURN OLD; END IF;
  RAISE EXCEPTION 'La historia de una alegación no se puede cambiar ni borrar';
END $$;
