import { render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { expect, test } from 'vitest';
import { casos } from '../demo/datos.js';
import { PantallaInventario } from '../src/index.js';

const { proceso, bienes, dineroCent, parteCent } = casos.carmen;
test('inventario: si la app trae sus alegaciones, sustituyen a los avisos y salen en solo lectura', async () => {
  const nada = () => {};
  render(<PantallaInventario {...{ proceso, bienes, dineroCent, parteCent }} soloLectura confirmado={false} onRecuerdo={nada} onConfirmar={nada} alegaciones={(id) => <p>Alegar {id ?? 'todo'}</p>} />);
  expect(screen.getByText('Alegar todo')).toBeTruthy();
  expect(screen.queryByText('Falta un bien')).toBeNull();
  await userEvent.click(screen.getByRole('button', { name: bienes[0].nombre }));
  expect(within(screen.getByRole('dialog')).getByText(`Alegar ${bienes[0].id}`)).toBeTruthy();
  expect(screen.queryByText('No estoy conforme con el valor')).toBeNull();
});
