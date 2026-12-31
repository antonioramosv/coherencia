/** Lo cifrado se guarda como texto. Aquí se convierte a lo que era, siempre a la vista de quien lo usa. */
export const cent = (v: string | null) => (v === null ? null : Number(v));
export const texto = (v: number | null | undefined) => (v == null ? null : String(v));
export const siNo = (v: boolean) => (v ? 'SI' : 'NO');
export const esSi = (v: string | null) => v === 'SI';

export const netoDe = (b: { valorCent: string | null; cargaCent: string; gravamenCent: string }) => Number(b.valorCent ?? 0) - Number(b.cargaCent) - Number(b.gravamenCent);
