-- CreateEnum
CREATE TYPE "accion_admin" AS ENUM ('PANEL_ABIERTO', 'CORREO_AUTORIZADO', 'CORREO_INVITADO', 'CORREO_RETIRADO', 'CUENTA_SUSPENDIDA', 'CUENTA_REACTIVADA', 'CREAR_PERMITIDO', 'CREAR_RETIRADO', 'SESIONES_CERRADAS', 'CUENTA_ELIMINADA', 'DEMO_CREADA', 'DEMO_ANULADA');

-- AlterEnum
ALTER TYPE "tipo_confirmacion" ADD VALUE 'ADMINISTRAR';

-- AlterTable
ALTER TABLE "sesion" ADD COLUMN     "admin_hasta" TIMESTAMPTZ;

-- AlterTable
ALTER TABLE "usuario" ADD COLUMN     "crea_herencias" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "suspendida_en" TIMESTAMPTZ;

-- CreateTable
CREATE TABLE "correo_autorizado" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "avisado_en" TIMESTAMPTZ,
    "creado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "correo_autorizado_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "registro_admin" (
    "id" UUID NOT NULL,
    "actor_id" UUID NOT NULL,
    "accion" "accion_admin" NOT NULL,
    "sobre_id" UUID,
    "creado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "registro_admin_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "enlace_demo" (
    "id" UUID NOT NULL,
    "nota" TEXT NOT NULL,
    "hash" TEXT NOT NULL,
    "secreto" TEXT NOT NULL,
    "caduca_en" TIMESTAMPTZ NOT NULL,
    "usos" INTEGER NOT NULL DEFAULT 0,
    "usado_en" TIMESTAMPTZ,
    "creado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "enlace_demo_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "enlace_demo_hash_key" ON "enlace_demo"("hash");

-- CreateIndex
CREATE UNIQUE INDEX "correo_autorizado_email_key" ON "correo_autorizado"("email");

-- CreateIndex
CREATE INDEX "registro_admin_creado_en_idx" ON "registro_admin"("creado_en");


-- El registro de administración tampoco se puede cambiar, ni desde la propia API
CREATE FUNCTION "registro_admin_inmutable"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'El registro de administración solo admite inserciones';
END $$;
CREATE TRIGGER "registro_admin_inmutable" BEFORE UPDATE OR DELETE ON "registro_admin" FOR EACH ROW EXECUTE FUNCTION "registro_admin_inmutable"();
CREATE TRIGGER "registro_admin_no_truncar" BEFORE TRUNCATE ON "registro_admin" FOR EACH STATEMENT EXECUTE FUNCTION "registro_admin_inmutable"();
