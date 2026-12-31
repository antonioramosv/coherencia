-- CreateTable
CREATE TABLE "mensaje" (
    "id" UUID NOT NULL,
    "n" BIGSERIAL NOT NULL,
    "proceso_id" UUID NOT NULL,
    "autor_id" UUID NOT NULL,
    "herencia_id" UUID,
    "destinatario_id" UUID,
    "texto" TEXT NOT NULL,
    "creado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mensaje_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "conversacion" (
    "id" UUID NOT NULL,
    "participante_id" UUID NOT NULL,
    "herencia_id" UUID,
    "otro_id" UUID,
    "leido_hasta" BIGINT NOT NULL DEFAULT 0,
    "leido_en" TIMESTAMPTZ,
    "avisado_en" TIMESTAMPTZ,
    "silenciada" BOOLEAN NOT NULL DEFAULT false,
    "bloqueada" BOOLEAN NOT NULL DEFAULT false,
    "creado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "conversacion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "mensaje_n_key" ON "mensaje"("n");

-- CreateIndex
CREATE INDEX "mensaje_proceso_id_herencia_id_n_idx" ON "mensaje"("proceso_id", "herencia_id", "n");

-- CreateIndex
CREATE INDEX "mensaje_autor_id_destinatario_id_n_idx" ON "mensaje"("autor_id", "destinatario_id", "n");

-- CreateIndex
CREATE INDEX "mensaje_destinatario_id_n_idx" ON "mensaje"("destinatario_id", "n");

-- CreateIndex
CREATE UNIQUE INDEX "conversacion_participante_id_herencia_id_key" ON "conversacion"("participante_id", "herencia_id");

-- CreateIndex
CREATE UNIQUE INDEX "conversacion_participante_id_otro_id_key" ON "conversacion"("participante_id", "otro_id");

-- AddForeignKey
ALTER TABLE "mensaje" ADD CONSTRAINT "mensaje_proceso_id_fkey" FOREIGN KEY ("proceso_id") REFERENCES "proceso"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mensaje" ADD CONSTRAINT "mensaje_autor_id_fkey" FOREIGN KEY ("autor_id") REFERENCES "participante"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mensaje" ADD CONSTRAINT "mensaje_herencia_id_fkey" FOREIGN KEY ("herencia_id") REFERENCES "herencia"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mensaje" ADD CONSTRAINT "mensaje_destinatario_id_fkey" FOREIGN KEY ("destinatario_id") REFERENCES "participante"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversacion" ADD CONSTRAINT "conversacion_participante_id_fkey" FOREIGN KEY ("participante_id") REFERENCES "participante"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversacion" ADD CONSTRAINT "conversacion_herencia_id_fkey" FOREIGN KEY ("herencia_id") REFERENCES "herencia"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversacion" ADD CONSTRAINT "conversacion_otro_id_fkey" FOREIGN KEY ("otro_id") REFERENCES "participante"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Un mensaje va a un grupo o a una persona, y no a una misma
ALTER TABLE "mensaje" ADD CONSTRAINT "mensaje_un_destino" CHECK (num_nonnulls("herencia_id", "destinatario_id") = 1 AND "destinatario_id" IS DISTINCT FROM "autor_id");
ALTER TABLE "conversacion" ADD CONSTRAINT "conversacion_un_destino" CHECK (num_nonnulls("herencia_id", "otro_id") = 1 AND "otro_id" IS DISTINCT FROM "participante_id");
ALTER TABLE "conversacion" ADD CONSTRAINT "conversacion_grupo_sin_bloqueo" CHECK (NOT "bloqueada" OR "otro_id" IS NOT NULL);

-- Lo escrito no se cambia ni se borra. Solo BorradoService puede quitarlo, con su proceso entero
CREATE FUNCTION "mensaje_inmutable"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' AND "se_borra_su_proceso"(to_jsonb(OLD)) THEN RETURN OLD; END IF;
  RAISE EXCEPTION 'Un mensaje no se puede cambiar ni borrar';
END $$;
CREATE TRIGGER "mensaje_inmutable" BEFORE UPDATE OR DELETE ON "mensaje" FOR EACH ROW EXECUTE FUNCTION "mensaje_inmutable"();
CREATE TRIGGER "mensaje_no_truncar" BEFORE TRUNCATE ON "mensaje" FOR EACH STATEMENT EXECUTE FUNCTION "mensaje_inmutable"();
