/**
 * E52: dos seguimientos en el mismo minuto al cierre del horario de Karla.
 *
 * scheduleFollowUps separa fu1 y fu2 al PROGRAMAR (9:00 y 10:30 del día
 * siguiente para una plática de la tarde), pero los dos caen en horario de
 * Karla y el worker los recorre al MISMO minuto de cierre (16:32). La
 * separación mínima al ENVIAR (esperaPorSeparacion) recorre el 2º.
 * Sin red ni base; con TZ=UTC como Railway.
 *
 *   npm run test:separacion
 */
process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgresql://prueba:prueba@localhost:5432/prueba';
const { proximaSalida, esperaPorSeparacion } = require('../dist/workers/followUpWorker');
const { clampToWindow, SEPARACION_MINIMA_MS } = require('../dist/services/follow-up');
const { getConfig } = require('../dist/config');

let fallos = 0;
const ok = (cond, nombre) => { console.log(`${cond ? '✅' : '❌'} ${nombre}`); if (!cond) fallos++; };
const mty = (fechaHora) => Date.parse(`${fechaHora}:00-06:00`);
const hhmm = (ms) => new Date(ms - 6 * 3600e3).toISOString().slice(11, 16);
const MIN = 60e3;

console.log('\nLa causa: los dos toques de una tanda se juntan al cierre de Karla');
const [c1, c2] = getConfig().follow_ups.cadence_hours;
const t0 = mty('2026-11-23T18:00'); // lunes, plática con Ana en la tarde
const fu1 = clampToWindow(t0 + c1 * 3600e3);
let fu2 = clampToWindow(t0 + c2 * 3600e3);
if (fu2 < fu1 + SEPARACION_MINIMA_MS) fu2 = clampToWindow(fu1 + SEPARACION_MINIMA_MS);
ok(hhmm(fu1) === '09:00' && hhmm(fu2) === '10:30', `programados separados: fu1 ${hhmm(fu1)}, fu2 ${hhmm(fu2)}`);
const sale1 = proximaSalida(fu1);
const sale2 = proximaSalida(fu2);
ok(sale1 === sale2 && hhmm(sale1) === '16:32', `en horario de Karla los dos se recorren al mismo minuto (${hhmm(sale1)} y ${hhmm(sale2)})`);

console.log('\nEl arreglo: separación al enviar');
// fu1 sale a las 16:32; fu2 corre segundos después.
const recorre = esperaPorSeparacion(sale1, sale2 + 5000);
ok(recorre !== null && hhmm(recorre) === '18:02', `fu2 junto a fu1 → se recorre a ${recorre && hhmm(recorre)} (no se pierde)`);
ok(recorre !== null && hhmm(clampToWindow(recorre)) === '18:02', '18:02 cae dentro de la ventana de envío 9–20');
ok(esperaPorSeparacion(sale1, sale1 + SEPARACION_MINIMA_MS) === null, 'a los 90 min exactos ya puede salir');
ok(esperaPorSeparacion(sale1, sale1 + 89 * MIN) !== null, 'a los 89 min todavía no');
ok(esperaPorSeparacion(0, sale2) === null, 'sin seguimiento previo sale normal');
ok(esperaPorSeparacion(mty('2026-11-20T18:00'), sale2) === null, 'el último fue hace días → sale normal');

console.log('\nSábado: Karla cierra a las 13:00');
const sab = proximaSalida(mty('2026-11-28T10:00'));
ok(hhmm(sab) === '13:02', `seguimiento del sábado 10:00 → ${hhmm(sab)}`);
const sab2 = esperaPorSeparacion(sab, sab + 30e3);
ok(sab2 !== null && hhmm(sab2) === '14:32', `el 2º del sábado → ${sab2 && hhmm(sab2)}`);

console.log(fallos ? `\n${fallos} prueba(s) fallaron.` : '\nTodo bien.');
process.exit(fallos ? 1 : 0);
