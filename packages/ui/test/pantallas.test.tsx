import { render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { expect, test, vi } from 'vitest';
import { casos, propuestaDe } from '../demo/datos.js';
import { PantallaDecision, PantallaInventario, PantallaPreferencias, PantallaPropuesta, type Preferencias } from '../src/index.js';

const { proceso, bienes, dineroCent, parteCent } = casos.carmen;
const nada = () => undefined;

test('inventario: la ficha permite añadir un recuerdo y cuestionar el valor', async () => {
  const u = userEvent.setup();
  const onRecuerdo = vi.fn();
  const onAviso = vi.fn();
  render(<PantallaInventario {...{ proceso, bienes, dineroCent, parteCent, onRecuerdo, onAviso }} confirmado={false} onConfirmar={nada} />);
  expect(screen.getByText('330.000 €')).toBeTruthy();
  await u.click(screen.getByRole('button', { name: 'Coche' }));
  const ficha = within(screen.getByRole('dialog', { name: 'Coche' }));
  await u.type(ficha.getByLabelText('Añadir un recuerdo'), 'Los viajes a la playa.');
  await u.click(ficha.getByText('Guardar recuerdo'));
  expect(onRecuerdo).toHaveBeenCalledWith('coche', 'Los viajes a la playa.');
  await u.click(ficha.getByText('No me cuadra el valor'));
  await u.type(ficha.getByLabelText(/Qué valor/), 'Menos.');
  await u.click(ficha.getByText('Enviar aviso'));
  expect(onAviso).toHaveBeenCalledWith({ tipo: 'valor_cuestionado', bienId: 'coche', texto: 'Menos.' });
});

test('preferencias: no se puede pasar del cupo, y se explica por qué', async () => {
  const u = userEvent.setup();
  const onEnviar = vi.fn();
  let actual: Preferencias = { niveles: {}, motivos: {}, aportacionMaxCent: 0 };
  const Prueba = () => {
    const [valor, setValor] = useState(actual);
    actual = valor;
    return <PantallaPreferencias {...{ proceso, bienes, parteCent, valor, onEnviar }} onCambio={setValor} onModificar={nada} />;
  };
  render(<Prueba />);
  const mucho = (bien: string) => within(screen.getByRole('group', { name: bien })).getByRole('radio', { name: 'Me importa mucho' });
  for (const b of ['Piso', 'Joyas', 'Piano']) await u.click(mucho(b));
  expect(actual.niveles).toEqual({ piso: 'mucho', joyas: 'mucho' });
  expect(screen.getByRole('alert').textContent).toContain('Piso y Joyas');
  await u.click(screen.getByText('Continuar'));
  expect(screen.getByText(/Piso no podrá ser para ti/).textContent).toContain('40.000');
  await u.click(screen.getByRole('button', { name: 'Aportar 1.000 € más' }));
  expect(actual.aportacionMaxCent).toBe(100_000);
  await u.click(screen.getByText('Continuar'));
  expect(onEnviar).not.toHaveBeenCalled();
  await u.click(screen.getByText('Enviar mis preferencias'));
  expect(onEnviar).toHaveBeenCalledOnce();
});

test('propuesta: aportar o recibir, y sin mínimo del grupo con dos personas', () => {
  const { rerender } = render(<PantallaPropuesta proceso={proceso} propuesta={propuestaDe('carmen', 'ana')} />);
  expect(screen.getByRole('heading', { name: /^Recibes/ }).textContent).toBe('Recibes Piso y Piano y aportas 43.000\u00a0€');
  expect(screen.getByText(/Nadie del grupo/)).toBeTruthy();
  rerender(<PantallaPropuesta proceso={proceso} propuesta={propuestaDe('manuelYRosa', 'bruno')} />);
  expect(screen.getByRole('heading', { name: /^Recibes/ }).textContent).toBe('Recibes Casa y 20.000\u00a0€ en dinero');
  expect(screen.queryByText(/Nadie del grupo/)).toBeNull();
  expect(screen.getByText('Qué se compensa entre las herencias')).toBeTruthy();
});

test('decisión: aceptar pide confirmación y rechazar exige motivo', async () => {
  const u = userEvent.setup();
  const onResponder = vi.fn();
  render(<PantallaDecision {...{ proceso, onResponder }} propuesta={propuestaDe('carmen', 'ana')} respondidas={0} />);
  await u.click(screen.getByText('No la acepto'));
  await u.click(screen.getByText('Enviar mi respuesta'));
  expect(onResponder).not.toHaveBeenCalled();
  expect(screen.getByRole('alert').textContent).toContain('Escribe un motivo');
  await u.type(screen.getByLabelText('Tu motivo'), 'Prefiero las joyas.');
  await u.click(screen.getByText('Enviar mi respuesta'));
  expect(onResponder).toHaveBeenLastCalledWith('rechaza', 'Prefiero las joyas.');
  await u.click(screen.getByText('Acepto la propuesta'));
  expect(onResponder).toHaveBeenCalledOnce();
  await u.click(screen.getByText('Sí, acepto'));
  expect(onResponder).toHaveBeenLastCalledWith('acepta');
});
