// EPUB 3 propio, sin dependencias. Escribe el zip a mano: "mimetype" va primero y sin comprimir,
// como exige el formato; lo demás va con deflate. Incluye nav.xhtml y toc.ncx (KOReader usa cualquiera).
import { deflateRawSync } from "node:zlib";
import { esc } from "./util.mjs";

const TABLA = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
export function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = TABLA[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

// archivos: [{ nombre, datos: string|Uint8Array, guardar?: true (sin comprimir) }]
export function zip(archivos, fecha = new Date()) {
  const enc = new TextEncoder();
  const hora = ((fecha.getUTCHours() << 11) | (fecha.getUTCMinutes() << 5) | (fecha.getUTCSeconds() >> 1)) & 0xffff;
  const dia = (((fecha.getUTCFullYear() - 1980) << 9) | ((fecha.getUTCMonth() + 1) << 5) | fecha.getUTCDate()) & 0xffff;
  const partes = [];
  const central = [];
  let pos = 0;
  for (const a of archivos) {
    const nombre = enc.encode(a.nombre);
    const crudo = typeof a.datos === "string" ? enc.encode(a.datos) : a.datos;
    const metodo = a.guardar ? 0 : 8;
    const datos = metodo ? new Uint8Array(deflateRawSync(crudo, { level: 9 })) : crudo;
    const crc = crc32(crudo);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // nombres en UTF-8
    local.writeUInt16LE(metodo, 8);
    local.writeUInt16LE(hora, 10);
    local.writeUInt16LE(dia, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(datos.length, 18);
    local.writeUInt32LE(crudo.length, 22);
    local.writeUInt16LE(nombre.length, 26);
    local.writeUInt16LE(0, 28);
    partes.push(local, nombre, datos);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0);
    c.writeUInt16LE(20, 4);
    c.writeUInt16LE(20, 6);
    c.writeUInt16LE(0x0800, 8);
    c.writeUInt16LE(metodo, 10);
    c.writeUInt16LE(hora, 12);
    c.writeUInt16LE(dia, 14);
    c.writeUInt32LE(crc, 16);
    c.writeUInt32LE(datos.length, 20);
    c.writeUInt32LE(crudo.length, 24);
    c.writeUInt16LE(nombre.length, 28);
    c.writeUInt32LE(pos, 42);
    central.push(c, nombre);
    pos += 30 + nombre.length + datos.length;
  }
  const tam = central.reduce((s, b) => s + b.length, 0);
  const fin = Buffer.alloc(22);
  fin.writeUInt32LE(0x06054b50, 0);
  fin.writeUInt16LE(archivos.length, 8);
  fin.writeUInt16LE(archivos.length, 10);
  fin.writeUInt32LE(tam, 12);
  fin.writeUInt32LE(pos, 16);
  return new Uint8Array(Buffer.concat([...partes, ...central, fin]));
}

export const CSS = `
html { -epub-hyphens: auto; }
body { font-family: serif; line-height: 1.45; margin: 0 0.4em; }
h1, h2, h3 { font-family: sans-serif; line-height: 1.2; page-break-after: avoid; }
h1 { font-size: 1.5em; margin: 0.6em 0 0.3em; border-bottom: 2px solid #222; padding-bottom: 0.2em; }
h2 { font-size: 1.2em; margin: 1.2em 0 0.3em; }
h3 { font-size: 1.05em; margin: 1em 0 0.2em; }
h2.fuente { page-break-before: always; font-size: 1.3em; border-bottom: 1px solid #222; padding-bottom: 0.15em; }
h1 + h2.fuente { page-break-before: avoid; }
p { margin: 0.35em 0; text-align: justify; }
.antetitulo { font-family: sans-serif; font-size: 0.75em; letter-spacing: 0.12em; text-transform: uppercase; color: #666; margin: 0.8em 0 0; }
.dato { font-family: sans-serif; font-size: 0.85em; color: #555; margin: 0.15em 0 0.5em; text-align: left; }
.nota { font-size: 0.85em; color: #666; font-style: italic; }
.cabecera { text-align: center; margin: 1.5em 0 1em; }
.cabecera .nombre { font-family: serif; font-size: 2.2em; font-weight: bold; margin: 0; }
.cabecera .fecha { font-family: sans-serif; font-size: 0.85em; letter-spacing: 0.1em; text-transform: uppercase; margin: 0.3em 0; border-top: 1px solid #222; border-bottom: 1px solid #222; padding: 0.25em 0; }
.clima { text-align: center; font-family: sans-serif; margin: 0.8em 0; }
.clima .grande { font-size: 1.6em; font-weight: bold; }
ul, ol { margin: 0.3em 0 0.6em 1.2em; padding: 0; }
li { margin: 0.25em 0; }
.hora { font-family: sans-serif; font-weight: bold; }
.cita { margin: 1em 0.6em; padding: 0.4em 0.8em; border-left: 4px solid #8e4ec6; font-size: 1.08em; }
.cita.red { border-left-color: #e5484d; } .cita.yellow { border-left-color: #e0b400; }
.cita.cyan { border-left-color: #0fa5c4; } .cita.gray { border-left-color: #8b8d98; }
.etiqueta { font-family: sans-serif; font-size: 0.75em; font-weight: bold; padding: 0 0.3em; color: #fff; background: #8e4ec6; }
.etiqueta.red { background: #e5484d; } .etiqueta.yellow { background: #b38f00; } .etiqueta.cyan { background: #0b819a; } .etiqueta.gray { background: #6b6d78; }
.paper { margin: 0 0 1.2em; }
.paper .resumen { font-size: 0.95em; }
.articulo img, figure img { max-width: 100%; }
figure { margin: 0.8em 0; text-align: center; }
figcaption { font-family: sans-serif; font-size: 0.8em; color: #555; }
a.nota-ref { text-decoration: none; font-size: 0.75em; vertical-align: super; }
aside.glosa { font-size: 0.9em; }
dl.glosario dt { font-weight: bold; margin-top: 0.4em; }
dl.glosario dd { margin: 0 0 0.2em 1em; }
.pregunta { margin: 0.8em 0; }
.respuesta { margin: 0.6em 0 1em; }
.vacio { color: #777; font-style: italic; }
hr { border: 0; border-top: 1px solid #999; margin: 1em 20%; }
`;

const xhtml = (titulo, cuerpo, idioma = "es") => `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="${idioma}" xml:lang="${idioma}">
<head><meta charset="utf-8"/><title>${esc(titulo)}</title><link rel="stylesheet" type="text/css" href="estilo.css"/></head>
<body>
${cuerpo}
</body>
</html>`;

const TIPOS_IMG = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", gif: "image/gif", svg: "image/svg+xml" };

// libro: { id, titulo, autor, fecha (ISO), idioma, capitulos: [{ id, titulo, cuerpo (XHTML), idioma?, enIndice?, sub?: [{ titulo, ancla }] }],
//          imagenes: [{ nombre: "img/x.jpg", bytes }] }
export function armarEpub(libro, ahora = new Date()) {
  const modificado = ahora.toISOString().replace(/\.\d{3}Z$/, "Z");
  const caps = libro.capitulos.map((c, i) => ({ ...c, archivo: `c${String(i + 1).padStart(2, "0")}-${c.id}.xhtml` }));
  const enIndice = caps.filter((c) => c.enIndice !== false);
  const manifiesto = [
    `<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>`,
    `<item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>`,
    `<item id="css" href="estilo.css" media-type="text/css"/>`,
    ...caps.map((c) => `<item id="${c.id}" href="${c.archivo}" media-type="application/xhtml+xml"/>`),
    ...(libro.imagenes || []).map((im, i) => `<item id="img${i}" href="${esc(im.nombre)}" media-type="${TIPOS_IMG[im.nombre.split(".").pop().toLowerCase()] || "image/jpeg"}"${i === 0 && libro.portada ? ' properties="cover-image"' : ""}/>`),
  ];
  const opf = `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid" xml:lang="${libro.idioma || "es"}">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:identifier id="uid">${esc(libro.id)}</dc:identifier>
<dc:title>${esc(libro.titulo)}</dc:title>
<dc:creator>${esc(libro.autor || "Periódico")}</dc:creator>
<dc:language>${libro.idioma || "es"}</dc:language>
<dc:date>${esc(libro.fecha)}</dc:date>
<meta property="dcterms:modified">${modificado}</meta>
</metadata>
<manifest>
${manifiesto.join("\n")}
</manifest>
<spine toc="ncx">
${caps.map((c) => `<itemref idref="${c.id}"/>`).join("\n")}
</spine>
</package>`;
  const nav = xhtml("Contenido", `<nav epub:type="toc" id="toc"><h1>Contenido</h1><ol>
${enIndice.map((c) => `<li><a href="${c.archivo}">${esc(c.titulo)}</a>${c.sub?.length ? `<ol>${c.sub.map((x) => `<li><a href="${c.archivo}#${x.ancla}">${esc(x.titulo)}</a></li>`).join("")}</ol>` : ""}</li>`).join("\n")}
</ol></nav>`);
  const ncx = `<?xml version="1.0" encoding="utf-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">
<head><meta name="dtb:uid" content="${esc(libro.id)}"/><meta name="dtb:depth" content="${enIndice.some((c) => c.sub?.length) ? 2 : 1}"/></head>
<docTitle><text>${esc(libro.titulo)}</text></docTitle>
<navMap>
${(() => {
  let orden = 0;
  const punto = (titulo, src, hijos = "") => { orden++; return `<navPoint id="n${orden}" playOrder="${orden}"><navLabel><text>${esc(titulo)}</text></navLabel><content src="${src}"/>${hijos}</navPoint>`; };
  return enIndice.map((c) => {
    const yo = orden + 1;
    orden++;
    const hijos = (c.sub || []).map((x) => punto(x.titulo, `${c.archivo}#${x.ancla}`)).join("");
    return `<navPoint id="n${yo}" playOrder="${yo}"><navLabel><text>${esc(c.titulo)}</text></navLabel><content src="${c.archivo}"/>${hijos}</navPoint>`;
  }).join("\n");
})()}
</navMap>
</ncx>`;
  const contenedor = `<?xml version="1.0" encoding="utf-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`;
  return zip([
    { nombre: "mimetype", datos: "application/epub+zip", guardar: true },
    { nombre: "META-INF/container.xml", datos: contenedor },
    { nombre: "OEBPS/content.opf", datos: opf },
    { nombre: "OEBPS/nav.xhtml", datos: nav },
    { nombre: "OEBPS/toc.ncx", datos: ncx },
    { nombre: "OEBPS/estilo.css", datos: CSS },
    ...caps.map((c) => ({ nombre: `OEBPS/${c.archivo}`, datos: xhtml(c.titulo, c.cuerpo, c.idioma || libro.idioma || "es") })),
    ...(libro.imagenes || []).map((im) => ({ nombre: `OEBPS/${im.nombre}`, datos: im.bytes, guardar: /\.(jpe?g|png|gif)$/i.test(im.nombre) })),
  ], ahora);
}

// Los capítulos llevan nombres de archivo predecibles; las secciones los necesitan para enlazar entre sí.
export const archivoDe = (capitulos, id) => {
  const i = capitulos.findIndex((c) => c.id === id);
  return i < 0 ? "" : `c${String(i + 1).padStart(2, "0")}-${id}.xhtml`;
};
