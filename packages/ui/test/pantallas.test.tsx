import { render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { expect, test, vi } from 'vitest';
import { casos, propuestaDe, REGLAS } from '../demo/datos.js';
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
  await u.click(ficha.getByText('No estoy conforme con el valor'));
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
  expect(screen.getByText(/Para recibir Piso haría falta aportar/).textContent).toContain('40.000');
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
  expect(screen.getByText('Mínimo del grupo')).toBeTruthy();
  rerender(<PantallaPropuesta proceso={proceso} propuesta={propuestaDe('manuelYRosa', 'bruno')} />);
  expect(screen.getByRole('heading', { name: /^Recibes/ }).textContent).toBe('Recibes Casa y 20.000\u00a0€ en dinero');
  expect(screen.queryByText('Mínimo del grupo')).toBeNull();
  expect(screen.getByText('En conjunto')).toBeTruthy();
});

test('compartir: solo en lo que se quiere, y se desmarca al dejar de quererlo', async () => {
  const u = userEvent.setup();
  let actual: Preferencias = { niveles: {}, motivos: {}, aportacionMaxCent: 0 };
  const Prueba = () => {
    const [valor, setValor] = useState(actual);
    actual = valor;
    return <PantallaPreferencias {...{ proceso, bienes, parteCent, valor }} onCambio={setValor} onEnviar={nada} onModificar={nada} />;
  };
  render(<Prueba />);
  const joyas = within(screen.getByRole('group', { name: 'Joyas' }));
  expect(joyas.queryByLabelText('Aceptaría compartirlo')).toBeNull();
  await u.click(joyas.getByRole('radio', { name: 'Me gustaría' }));
  expect((joyas.getByLabelText('Aceptaría compartirlo') as HTMLInputElement).checked).toBe(false);
  await u.click(joyas.getByLabelText('Aceptaría compartirlo'));
  expect(actual.compartiria).toEqual(['joyas']);
  await u.click(joyas.getByRole('radio', { name: 'Prefiero no recibirlo' }));
  expect(actual.compartiria).toEqual([]);
  expect(joyas.queryByLabelText('Aceptaría compartirlo')).toBeNull();
});

test('propuesta: un bien compartido dice qué parte, con quién y qué riesgo tiene', () => {
  render(<PantallaPropuesta proceso={proceso} propuesta={propuestaDe('carmen', 'ana', true)} />);
  expect(screen.getByRole('heading', { name: /^Recibes/ }).textContent).toContain('la mitad de Joyas');
  expect(screen.getByText('Te corresponde la mitad. Lo compartes con Carla.')).toBeTruthy();
  expect(screen.getByText(/queda en copropiedad/)).toBeTruthy();
});

test('decisión: estar de acuerdo pide confirmación y alegar exige motivo', async () => {
  const u = userEvent.setup();
  const onAceptar = vi.fn();
  const onAlegar = vi.fn();
  const props = { proceso, onAceptar, onAlegar, propuesta: propuestaDe('carmen', 'ana'), respondidas: 0 };
  const { rerender } = render(<PantallaDecision {...props} regla={{ tipo: 'unanimidad' }} />);
  expect(screen.getByRole('heading', { name: 'Acuerdo de todos' })).toBeTruthy();
  await u.click(screen.getByRole('button', { name: 'Alegar' }));
  await u.click(screen.getByText('Enviar alegación'));
  expect(onAlegar).not.toHaveBeenCalled();
  expect(screen.getByRole('alert').textContent).toContain('Escribe un motivo');
  await u.selectOptions(screen.getByLabelText('¿Sobre qué quieres alegar?'), 'Joyas');
  await u.type(screen.getByLabelText('Tu motivo'), 'Prefiero las joyas.');
  await u.click(screen.getByText('Enviar alegación'));
  expect(onAlegar).toHaveBeenLastCalledWith({ bienId: 'joyas', motivo: 'Prefiero las joyas.' });
  await u.click(screen.getByRole('button', { name: 'Estoy de acuerdo' }));
  expect(onAceptar).not.toHaveBeenCalled();
  await u.click(screen.getByText('Sí, estoy de acuerdo'));
  expect(onAceptar).toHaveBeenCalledOnce();

  // Otra regla trae sus textos, y la contestación se ve junto a la alegación
  const alegada = { decision: 'alega', fecha: '2027-02-08', alegacion: { motivo: 'No cuadra.' } } as const;
  rerender(<PantallaDecision {...props} regla={REGLAS.contador} respuesta={alegada} />);
  expect(screen.getByRole('heading', { name: 'Contador-partidor del testamento' })).toBeTruthy();
  expect(screen.getByRole('status').textContent).toContain('Pendiente de contestación');
  expect(screen.queryByRole('button', { name: 'Alegar' })).toBeNull();
  rerender(<PantallaDecision {...props} regla={REGLAS.contador} respuesta={{ ...alegada, contestacion: { resultado: 'aceptada', texto: 'Lo reviso.', fecha: '2027-02-09' } }} />);
  expect(screen.getByRole('status').textContent).toContain('Aceptada. Lo reviso.');
});
