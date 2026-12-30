-- CreateEnum
CREATE TYPE "fase" AS ENUM ('BORRADOR', 'INVENTARIO', 'PREFERENCIAS', 'PROPUESTA', 'RECLAMACIONES', 'ACEPTACION', 'CERRADO', 'PAUSADO', 'SIN_ACUERDO');

-- CreateEnum
CREATE TYPE "rol" AS ENUM ('COORDINADOR', 'HEREDERO', 'REPRESENTANTE', 'OBSERVADOR');

-- CreateEnum
CREATE TYPE "estado_invitacion" AS ENUM ('SIN_INVITAR', 'ENVIADA', 'ACEPTADA');

-- CreateTable
CREATE TABLE "usuario" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "nombre" TEXT,
    "idioma" TEXT NOT NULL DEFAULT 'es',
    "creado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "usuario_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "enlace_acceso" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "hash" TEXT NOT NULL,
    "caduca_en" TIMESTAMPTZ NOT NULL,
    "usado_en" TIMESTAMPTZ,
    "invitacion_id" UUID,
    "creado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "enlace_acceso_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sesion" (
    "id" UUID NOT NULL,
    "hash" TEXT NOT NULL,
    "usuario_id" UUID NOT NULL,
    "caduca_en" TIMESTAMPTZ NOT NULL,
    "creado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "sesion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "proceso" (
    "id" UUID NOT NULL,
    "nombre" TEXT NOT NULL,
    "fase" "fase" NOT NULL DEFAULT 'BORRADOR',
    "fase_previa" "fase",
    "plazo_fase" TIMESTAMPTZ,
    "dinero_conjunto" BOOLEAN NOT NULL DEFAULT false,
    "version" INTEGER NOT NULL DEFAULT 0,
    "creado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "proceso_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "herencia" (
    "id" UUID NOT NULL,
    "proceso_id" UUID NOT NULL,
    "nombre" TEXT NOT NULL,
    "fallecido_nombre" TEXT NOT NULL,
    "fecha_fallecimiento" DATE,
    "territorio" TEXT,
    "hay_testamento" BOOLEAN,
    "version" INTEGER NOT NULL DEFAULT 0,
    "creado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "herencia_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "participante" (
    "id" UUID NOT NULL,
    "proceso_id" UUID NOT NULL,
    "usuario_id" UUID,
    "nombre" TEXT NOT NULL,
    "email" TEXT,
    "rol" "rol" NOT NULL,
    "representa_a_id" UUID,
    "es_arbitro" BOOLEAN NOT NULL DEFAULT false,
    "estado_invitacion" "estado_invitacion" NOT NULL DEFAULT 'SIN_INVITAR',
    "version" INTEGER NOT NULL DEFAULT 0,
    "creado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "participante_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cuota" (
    "id" UUID NOT NULL,
    "herencia_id" UUID NOT NULL,
    "participante_id" UUID NOT NULL,
    "cuota_num" INTEGER NOT NULL,
    "cuota_den" INTEGER NOT NULL,
    "creado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "cuota_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invitacion" (
    "id" UUID NOT NULL,
    "participante_id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "hash" TEXT NOT NULL,
    "caduca_en" TIMESTAMPTZ NOT NULL,
    "aceptada_en" TIMESTAMPTZ,
    "revocada_en" TIMESTAMPTZ,
    "creado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "invitacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "evento" (
    "id" UUID NOT NULL,
    "proceso_id" UUID NOT NULL,
    "actor_id" UUID,
    "accion" TEXT NOT NULL,
    "datos" JSONB NOT NULL DEFAULT '{}',
    "visibilidad" TEXT NOT NULL DEFAULT 'TODOS',
    "creado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "evento_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "usuario_email_key" ON "usuario"("email");

-- CreateIndex
CREATE UNIQUE INDEX "enlace_acceso_hash_key" ON "enlace_acceso"("hash");

-- CreateIndex
CREATE INDEX "enlace_acceso_email_creado_en_idx" ON "enlace_acceso"("email", "creado_en");

-- CreateIndex
CREATE UNIQUE INDEX "sesion_hash_key" ON "sesion"("hash");

-- CreateIndex
CREATE INDEX "sesion_usuario_id_idx" ON "sesion"("usuario_id");

-- CreateIndex
CREATE INDEX "herencia_proceso_id_idx" ON "herencia"("proceso_id");

-- CreateIndex
CREATE INDEX "participante_usuario_id_idx" ON "participante"("usuario_id");

-- CreateIndex
CREATE UNIQUE INDEX "participante_proceso_id_usuario_id_key" ON "participante"("proceso_id", "usuario_id");

-- CreateIndex
CREATE UNIQUE INDEX "participante_proceso_id_email_key" ON "participante"("proceso_id", "email");

-- CreateIndex
CREATE UNIQUE INDEX "cuota_herencia_id_participante_id_key" ON "cuota"("herencia_id", "participante_id");

-- CreateIndex
CREATE UNIQUE INDEX "invitacion_hash_key" ON "invitacion"("hash");

-- CreateIndex
CREATE INDEX "invitacion_participante_id_idx" ON "invitacion"("participante_id");

-- CreateIndex
CREATE INDEX "evento_proceso_id_creado_en_idx" ON "evento"("proceso_id", "creado_en");

-- AddForeignKey
ALTER TABLE "sesion" ADD CONSTRAINT "sesion_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "herencia" ADD CONSTRAINT "herencia_proceso_id_fkey" FOREIGN KEY ("proceso_id") REFERENCES "proceso"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "participante" ADD CONSTRAINT "participante_proceso_id_fkey" FOREIGN KEY ("proceso_id") REFERENCES "proceso"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "participante" ADD CONSTRAINT "participante_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "participante" ADD CONSTRAINT "participante_representa_a_id_fkey" FOREIGN KEY ("representa_a_id") REFERENCES "participante"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cuota" ADD CONSTRAINT "cuota_herencia_id_fkey" FOREIGN KEY ("herencia_id") REFERENCES "herencia"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cuota" ADD CONSTRAINT "cuota_participante_id_fkey" FOREIGN KEY ("participante_id") REFERENCES "participante"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invitacion" ADD CONSTRAINT "invitacion_participante_id_fkey" FOREIGN KEY ("participante_id") REFERENCES "participante"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evento" ADD CONSTRAINT "evento_proceso_id_fkey" FOREIGN KEY ("proceso_id") REFERENCES "proceso"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Reglas que Prisma no sabe expresar

ALTER TABLE "cuota" ADD CONSTRAINT "cuota_valida" CHECK ("cuota_num" > 0 AND "cuota_den" > 0 AND "cuota_num" <= "cuota_den");
ALTER TABLE "participante" ADD CONSTRAINT "arbitro_observador" CHECK (NOT "es_arbitro" OR "rol" = 'OBSERVADOR');
ALTER TABLE "participante" ADD CONSTRAINT "representante_representa" CHECK (("rol" = 'REPRESENTANTE') = ("representa_a_id" IS NOT NULL));

-- El registro solo admite inserciones
CREATE FUNCTION "evento_solo_insercion"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'La tabla evento solo admite inserciones';
END $$;
CREATE TRIGGER "evento_inmutable" BEFORE UPDATE OR DELETE ON "evento" FOR EACH ROW EXECUTE FUNCTION "evento_solo_insercion"();
CREATE TRIGGER "evento_no_truncar" BEFORE TRUNCATE ON "evento" FOR EACH STATEMENT EXECUTE FUNCTION "evento_solo_insercion"();
