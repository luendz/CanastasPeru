// Comprueba lo que se envía a Mercado Pago: node scripts/probar-preferencia-mp.mjs
import assert from "node:assert/strict";
import { compradorPreferencia, envioPreferencia, itemsPreferencia } from "../lib/preferencia-mp.ts";

const suma = (items) => Math.round(items.reduce((s, i) => s + i.unit_price * i.quantity, 0) * 100) / 100;
const lineas = [{ nombre: "Canasta", cantidad: 3, precio: 224.9 }, { nombre: "Tarjeta de dedicatoria", cantidad: 1, precio: 2 }];

// Los ítems siempre suman el total de la base.
assert.equal(suma(itemsPreferencia("IP-1", 696.7, lineas)), 696.7);
assert.equal(itemsPreferencia("IP-1", 696.7, lineas).at(-1).unit_price, 20);
assert.equal(itemsPreferencia("IP-1", 676.7, lineas).length, 2); // Delivery gratis: sin línea.
assert.deepEqual(itemsPreferencia("IP-1", 600, lineas).map((i) => i.unit_price), [600]); // Precio desactualizado.
assert.deepEqual(itemsPreferencia("IP-1", 50, []).map((i) => i.unit_price), [50]);

const datos = (telefono, documento) => ({ cliente: { nombres: "Ana", apellidos: "Pérez", email: "a@b.pe", telefono }, comprobante: { documento } });
for (const t of ["999 888 777", "+51 999888777", "0051999888777"]) assert.equal(compradorPreferencia(datos(t, ""), true).phone.number, "999888777");
assert.equal(compradorPreferencia(datos("123", "12"), true).phone, undefined);
assert.equal(compradorPreferencia(datos("123", "12"), true).identification, undefined);
assert.equal(compradorPreferencia(datos("", "12345678"), true).identification.type, "DNI");
assert.equal(compradorPreferencia(datos("", "20123456789"), true).identification.type, "RUC");
assert.equal(compradorPreferencia(datos("", ""), false).email, undefined);
assert.equal(compradorPreferencia({}, true).name, undefined);
assert.equal(envioPreferencia({ entrega: { distrito: "Lince" } }), undefined);
console.log("OK");
