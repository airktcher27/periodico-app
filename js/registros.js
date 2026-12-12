// Cómo se parten los datos del Periódico en registros para sincronizar (módulo común).
//   ajustes/general   título, ciudad, secciones, cantidades, estilo y avisos (ntfy) → los escribe la app
//   fuentes/<id>      cada blog o revista que sigues (RSS)                         → los escribe la app
// El generador (GitHub Actions) solo los lee; lo que produce va a la rama "ediciones".

export function aRegistros(d) {
  return [
    { col: "ajustes", id: "general", ...d.ajustes },
    ...d.fuentes.map((f, i) => ({ col: "fuentes", ...f, orden: i })),
  ];
}

const sin = (r) => {
  const { col, id, updatedAt, dev, deleted, ...resto } = r;
  return resto;
};

export function desdeRegistros(regs) {
  const aj = regs.find((r) => r.col === "ajustes" && r.id === "general");
  const fuentes = regs
    .filter((r) => r.col === "fuentes")
    .sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0))
    .map((r) => {
      const { col, updatedAt, dev, deleted, orden, ...f } = r;
      return f;
    });
  return { ajustes: aj ? sin(aj) : {}, fuentes };
}
