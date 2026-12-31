-- Documentos de una herencia entera, como el testamento
ALTER TABLE "adjunto" ALTER COLUMN "bien_id" DROP NOT NULL, ADD COLUMN "herencia_id" UUID;
ALTER TABLE "adjunto" ADD CONSTRAINT "adjunto_herencia_id_fkey" FOREIGN KEY ("herencia_id") REFERENCES "herencia"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "adjunto" ADD CONSTRAINT "adjunto_de_un_solo_sitio" CHECK (num_nonnulls("bien_id", "herencia_id") = 1 AND ("herencia_id" IS NULL OR "tipo" = 'DOCUMENTO'));
CREATE INDEX "adjunto_herencia_id_idx" ON "adjunto"("herencia_id");
