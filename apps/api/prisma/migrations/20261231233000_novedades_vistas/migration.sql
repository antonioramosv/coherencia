-- Campana de avisos: hasta cuándo ha visto las novedades
ALTER TABLE "usuario" ADD COLUMN     "novedades_vistas_en" TIMESTAMPTZ;
