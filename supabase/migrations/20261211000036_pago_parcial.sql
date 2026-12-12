-- Estado de pago "parcial": el cliente pagó el 50 % como adelanto.
-- El webhook de Mercado Pago (registrar_pago_mp) no cambia: solo pasa a
-- 'pagado' con un pago aprobado por el total y, si no, conserva el estado.
alter table public.ordenes drop constraint if exists ordenes_estado_pago_check;
alter table public.ordenes add constraint ordenes_estado_pago_check
  check (estado_pago in ('pendiente', 'parcial', 'pagado'));
