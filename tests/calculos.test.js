import { describe, it, expect } from 'vitest';
import { redondear, calcularLinea, calcularTotales, convertir, estadoCobro, importePendiente, transicionValida, repartirReserva, consumirFEFO } from '../src/lib/calculos.js';

describe('Cálculo de importes (RF61, RF62)', () => {
  it('redondea a 2 decimales sin errores de coma flotante', () => {
    expect(redondear(1.005)).toBe(1.01);
    expect(redondear(0.1 + 0.2)).toBe(0.3);
    expect(redondear('abc')).toBe(0);
  });

  it('calcula el subtotal de una línea con y sin descuento', () => {
    expect(calcularLinea({ cantidad: 3, precioUnitario: 1500 })).toBe(4500);
    expect(calcularLinea({ cantidad: 10, precioUnitario: 24, descuentoPct: 10 })).toBe(216);
  });

  it('calcula subtotal, descuento general y total', () => {
    const lineas = [
      { cantidad: 2, precioUnitario: 7200, descuentoPct: 0 },
      { cantidad: 5, precioUnitario: 1500, descuentoPct: 20 },
    ];
    expect(calcularTotales(lineas, 0)).toEqual({ subtotal: 20400, descuento: 0, total: 20400 });
    expect(calcularTotales(lineas, 5)).toEqual({ subtotal: 20400, descuento: 1020, total: 19380 });
  });
});

describe('Conversión de monedas (RF84)', () => {
  it('convierte CUP a USD y USD a CUP con el tipo de cambio', () => {
    expect(convertir(3200, 'CUP', 'USD', 320)).toBe(10);
    expect(convertir(10, 'USD', 'CUP', 320)).toBe(3200);
  });
  it('no convierte cuando la moneda es la misma', () => {
    expect(convertir(55.5, 'USD', 'USD', 320)).toBe(55.5);
  });
  it('rechaza un tipo de cambio inválido', () => {
    expect(() => convertir(10, 'USD', 'CUP', 0)).toThrow();
  });
});

describe('Cobro de facturas (RF97, RF98)', () => {
  it('determina el estado de cobro', () => {
    expect(estadoCobro(1000, 0)).toBe('PENDIENTE');
    expect(estadoCobro(1000, 400)).toBe('PARCIAL');
    expect(estadoCobro(1000, 1000)).toBe('PAGADA');
    expect(estadoCobro(1000, 999.998)).toBe('PAGADA');
  });
  it('calcula el importe pendiente sin valores negativos', () => {
    expect(importePendiente(1000, 250.5)).toBe(749.5);
    expect(importePendiente(1000, 1200)).toBe(0);
  });
});

describe('Estados del pedido (RF65)', () => {
  it('permite solo las transiciones del proceso comercial', () => {
    expect(transicionValida('PENDIENTE', 'CONFIRMADO')).toBe(true);
    expect(transicionValida('CONFIRMADO', 'EN_PREPARACION')).toBe(true);
    expect(transicionValida('EN_PREPARACION', 'DESPACHADO')).toBe(true);
    expect(transicionValida('DESPACHADO', 'ENTREGADO')).toBe(true);
    expect(transicionValida('PENDIENTE', 'ENTREGADO')).toBe(false);
    expect(transicionValida('DESPACHADO', 'CANCELADO')).toBe(false);
    expect(transicionValida('ENTREGADO', 'PENDIENTE')).toBe(false);
    expect(transicionValida('CANCELADO', 'CONFIRMADO')).toBe(false);
  });
});

describe('Reserva de mercancías (RF64)', () => {
  it('reserva en un solo almacén cuando alcanza', () => {
    const r = repartirReserva([{ almacenId: 1, disponible: 10 }, { almacenId: 2, disponible: 50 }], 20);
    expect(r).toEqual({ reparto: [{ almacenId: 2, cantidad: 20 }], faltante: 0 });
  });
  it('reparte entre almacenes y reporta el faltante', () => {
    const r = repartirReserva([{ almacenId: 1, disponible: 10 }, { almacenId: 2, disponible: 5 }], 20);
    expect(r.reparto).toEqual([{ almacenId: 1, cantidad: 10 }, { almacenId: 2, cantidad: 5 }]);
    expect(r.faltante).toBe(5);
  });
  it('ignora almacenes sin disponibilidad', () => {
    expect(repartirReserva([{ almacenId: 1, disponible: 0 }], 3).faltante).toBe(3);
  });
});

describe('Lotes FEFO (RF48)', () => {
  it('consume primero el lote que vence antes', () => {
    const lotes = [
      { id: 1, cantidad: 10, vencimiento: '2027-01-01' },
      { id: 2, cantidad: 10, vencimiento: '2026-06-01' },
      { id: 3, cantidad: 10, vencimiento: null },
    ];
    expect(consumirFEFO(lotes, 15)).toEqual([{ id: 2, cantidad: 10 }, { id: 1, cantidad: 5 }]);
  });
});
