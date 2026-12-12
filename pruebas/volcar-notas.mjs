// Vuelca las notas de los medios de noticias (titular, medio, primeras palabras) como JSON en el
// registro, para ajustar el agrupamiento. Solo contenido público de los medios.
import { crearRed } from "../generador/red.mjs";
import { MEDIOS, notasDe } from "../generador/secciones/noticias.mjs";
import { textoPlano } from "../generador/html.mjs";
const red = crearRed(fetch, { timeout: 15000 });
for (const donde of ["colombia", "mundo"]) {
  for (const f of MEDIOS[donde]) {
    try {
      for (const n of notasDe(await red.texto(f.url, { intentos: 1 }), f, { desde: Date.now() - 30 * 36e5 })) {
        console.log("NOTA " + JSON.stringify({ donde, medio: n.medio, agregador: n.agregador, id: n.id, fecha: n.fecha, titulo: n.titulo, lead: textoPlano(n.agregador ? "" : n.html).split(/\s+/).slice(0, 40).join(" "), palabras: textoPlano(n.html).split(/\s+/).length }));
      }
    } catch {}
  }
}
