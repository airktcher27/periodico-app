# Periódico

Tu periódico de cada mañana, armado con tus cosas y entregado como EPUB en tu lector (KOReader).

Página: https://airktcher27.github.io/periodico-app/

## Qué trae

- **Portada**: el clima del día (lluvia por horas, temperatura a las 7, índice UV), tus cuentas regresivas de Inicio, tu viaje si hay uno cerca y avisos.
- **Agenda**: las clases del día, las entregas y parciales que vienen (Semestre) y tus recordatorios (Notas).
- **La semana** (domingos): lo que leíste y estudiaste, y lo que viene.
- **Colombia** y **El mundo**: las 2 noticias (o las que elijas) que más medios están cubriendo en las últimas 30 horas. Se leen los feeds de varios medios (Colombia: El Tiempo, Semana, El Colombiano, Infobae, Caracol Radio, La Silla Vacía y Google Noticias; mundo: BBC Mundo, El País, DW, France 24, RFI, El Mundo, Infobae, El Tiempo y Google Noticias), se agrupan los titulares que hablan de lo mismo y gana el grupo que cubren más medios distintos. Se dejan por fuera loterías, deportes y farándula, y lo que ya salió pesa la mitad para no repetir. Sale el texto de la nota más completa y la lista de medios que la cubren.
- **Finanzas** y **Finanzas en inglés**: lo mismo que Colombia y El mundo, con medios económicos. En español: Valora Analitik, La República, Portafolio, El Tiempo, Semana, Infobae, El Colombiano, Bloomberg Línea, El País y Google Noticias. En inglés: CNBC, MarketWatch, BBC, NPR, The New York Times, CBS News y Google News (que suma Reuters, Financial Times, Fortune y otros); de los medios en inglés casi siempre sale el resumen y el enlace. Sin el precio del dólar del día, transmisiones en vivo ni listas de ofertas. Eliges cuántas noticias salen (2 por defecto).
- **Normas financieras**: decretos, circulares, resoluciones, leyes y proyectos de Colombia sobre bancos, crédito, impuestos, pensiones, inversión y pagos (Superfinanciera, URF, Banco de la República, MinHacienda, DIAN y el Congreso), de las últimas 48 horas, según Valora Analitik, La República, Portafolio, El Tiempo, Infobae y Ámbito Jurídico. Se juntan las notas que cuentan lo mismo y van primero las que nombran a un regulador o que más medios cubren. Lo que ya salió en Finanzas no se repite, y si un día no hay nada, la sección no sale.
- **Papers nuevos**: lo nuevo de las revistas y autores que sigues en Paideia (OpenAlex), con el resumen completo. Si subrayas uno en el lector, al día siguiente queda en la **bandeja de Paideia**.
- **Un subrayado tuyo**: uno de tus subrayados de Biblioteca, de los colores que elijas. No se repite hasta que salgan todos.
- **Leer en portugués**: artículos recientes de Agência Brasil (noticias), de sitios de games (MeuPlayStation, GameHall, GameBlast, Nintendo Blast) y de anime (JBox, Anime United, IntoxiAnime, AnimeNew) y de finanças (Agência Brasil, InfoMoney, Money Times, Seu Dinheiro, E-Investidor, Suno; de estas solo las que traen el texto completo). Los temas se turnan cada día y eliges cuántos artículos salen (2 por defecto). Las palabras poco comunes llevan su traducción en una nota al pie (tócala en el lector).
- **Lo que sigues**: lo nuevo de los blogs y revistas que agregues (RSS), con el texto completo cuando el blog lo publica.
- **Repaso**: las preguntas de Paideia que te tocan hoy y las palabras que buscaste en el lector, con las respuestas al final.

## Cómo funciona

- **El generador** (`generador/generar.mjs`) lo corre cada mañana a las 5:17 de Bogotá el disparo de cron-job.org, y GitHub Actions a las 5:17 y 6:17 como respaldo (una corrida del horario que llega fuera de la mañana no hace nada). Si ya hiciste la de hoy a mano, la de las 5:17 la vuelve a armar con lo más nuevo. Lee tus apps (descifra con las contraseñas que pongas como secretos), arma el EPUB y lo deja en la rama `ediciones` del repo privado `periodico-datos`. Si configuras ntfy, te avisa al celular.
- **El plugin de KOReader** (`plugin/periodico.koplugin`) baja la edición apenas el lector tiene wifi, guarda las últimas que elijas en la carpeta `Periódico` y manda de vuelta tus subrayados del periódico y las palabras que buscas (`lector.json` en `periodico-datos`).
- **La página** (esta app) es donde eliges qué secciones salen y cuánto traen, agregas blogs, lees la edición en el celular o el PC, bajas ediciones anteriores y bajas el plugin. Tiene los 6 estilos de tus apps (Sereno, Daylight, Panel, Gatitos, Tinta y Sobrio con sus 12 tonos) en claro, oscuro y Negro, y el ajuste de Movimiento que comparten. Tus ajustes van cifrados en `periodico-datos/datos.enc.json`, como en tus otras apps.

## Ponerlo a andar (una sola vez)

1. **Repo público y página**: en `periodico-app` → Settings → General, cámbialo a **público** (así Actions y Pages son gratis; tus datos quedan en `periodico-datos`, que sigue privado). Luego Settings → Pages → *Deploy from a branch* → `main` / raíz.
2. **Token de la página**: un token *fine-grained* con acceso a `periodico-datos` y `periodico-app`, y los permisos **Contents: Read and write** y **Actions: Read and write**. Abre la página, toca **Conectar**, pégalo y crea la contraseña de cifrado del Periódico.
3. **Secretos del generador**: en `periodico-app` → Settings → Secrets and variables → Actions:
   - `PERIODICO_TOKEN`: un token *fine-grained* con **Contents: Read** en `semestre-datos`, `notas-datos`, `biblioteca-datos`, `viaje-datos` e `inicio-datos`, y **Contents: Read and write** en `paideia-datos` (para la bandeja) y `periodico-datos`.
   - `PERIODICO_CLAVE`: la contraseña de cifrado del Periódico.
   - `SEMESTRE_CLAVE`, `NOTAS_CLAVE`, `BIBLIOTECA_CLAVE`, `PAIDEIA_CLAVE`, `VIAJE_CLAVE`, `INICIO_CLAVE`: la contraseña de cada app. Si falta una, su sección no sale y la portada te lo dice.
4. **Probar**: en la página toca **Hacer la de hoy**. En unos minutos aparece la edición; toca **Leer aquí** para verla.
5. **Plugin**: en la página, pestaña **Lector**, sigue los pasos. Crea un token aparte solo para el lector (acceso solo a `periodico-datos`, **Contents: Read and write**), pégalo y toca **Bajar el plugin**: el zip ya lleva tu usuario y ese token, así no tienes que escribirlo en el lector. Descomprímelo en `applications/koreader/plugins/` del PocketBook y reinicia KOReader. Borra el zip del computador después.
6. **Aviso al celular** (opcional): en Ajustes → ntfy, genera un tema o usa el de Vigía.

## En el lector

En **🛠 Herramientas → Más herramientas → Periódico**:
- **Abrir el de hoy** y **Bajar ahora**.
- **Mandar subrayados y palabras** (también se mandan solos al cerrar un periódico y antes de cada descarga).
- Bajar solo con wifi (activado), abrirlo apenas llegue, y cuántas ediciones guardar en el lector.
- **Configurar**: usuario, repo, token y carpeta, por si no usaste el zip de la página.

## Privacidad

El registro de cada ronda de Actions es público, así que el generador solo escribe cuántas cosas salieron (secciones, papers, imágenes), nunca títulos, nombres ni textos. Todo lo que arma va al repo privado `periodico-datos`. Los secretos solo los usa el generador. El token del lector solo puede tocar `periodico-datos`.

## Desarrollo

- `npm test` corre las pruebas del generador (necesita una copia de `paideia-app` en `PAIDEIA_APP_DIR`).
- `luajit pruebas/plugin_prueba.lua` prueba el plugin con un KOReader simulado.
- `js/comun/` es el módulo de sincronización compartido con tus otras apps: no lo edites aquí.

## Créditos

- Lista de frecuencia del portugués: [FrequencyWords](https://github.com/hermitdave/FrequencyWords) (Hermit Dave), licencia CC BY-SA 4.0, a partir de OpenSubtitles.
- Artículos en portugués: [Agência Brasil](https://agenciabrasil.ebc.com.br/) (EBC), con atribución, como pide su licencia. Los de games y anime, y las noticias de Colombia y el mundo, se reproducen solo para tu lectura personal en tu repo privado, con el enlace a la fuente.
- Papers: [OpenAlex](https://openalex.org/). Clima y ciudades: [Open-Meteo](https://open-meteo.com/). Traducciones: [MyMemory](https://mymemory.translated.net/).
- Gatos de Gatitos y Tinta: stickers de uso libre (ver `img/gatos/LEEME.md`).

## Versiones

- **0.4.0**: noticias de finanzas y normas financieras.
  - Secciones nuevas **Finanzas** (en español), **Finanzas en inglés** y **Normas financieras** de Colombia. Salen encendidas; las apagas o eliges cuántas noticias traen en la pestaña Secciones.
  - «Leer en portugués» tiene el tema nuevo **Finanças**. Se agrega una sola vez a tus temas; si lo quitas, queda quitado.
  - «Probar fuentes» ahora prueba también las fuentes de finanzas y de normas, y dice cuáles no respondieron.
  - El plugin del lector y el horario de la edición no cambian.
- **0.3.1**: la edición ya no sale de madrugada. GitHub a veces atrasa su corrida de las 5:17 hasta pasada la medianoche del día siguiente (el 15 de diciembre llegó a las 2:38 a. m.) y el generador la tomaba como la edición del día, así que la de las 5:17 se la saltaba. Ahora una corrida del horario solo cuenta entre las 5:00 y las 11:59 de Bogotá; fuera de esa franja no hace nada. Solo cambia el generador.
- **0.3.0**: estilo Sobrio y movimiento en la página (base común de tus apps). Solo cambia la página: el generador, la edición diaria y el plugin del lector siguen igual.
  - Ajustes → Estilo trae **Sobrio**; con Sobrio aparece la fila **Tono** (12 colores). Nueva fila **Movimiento**: Según el sistema, Completo, Suave o Apagado (vale para todas tus apps en este equipo).
  - La edición de hoy y las tarjetas entran escalonadas al abrir, los blogs se levantan al pasar el cursor y los botones se hunden al tocarlos; las pestañas cambian con un deslizamiento; los diálogos y avisos entran y salen suaves; el estilo y el modo nuevos se extienden en círculo desde el botón; «Sincronizado» dibuja un check; en listas largas las tarjetas aparecen al llegar y sale un botón para volver arriba.
- **0.2.0**: secciones Colombia y El mundo; games y anime en «Leer en portugués»; periódicos sugeridos en «Lo que sigues».
- **0.2.1**: fuentes sugeridas por interés (psicología, forense, psicoanálisis, datos y Python, filosofía y política, cine, juegos de PC, anime, producción musical y portugués), todas con el feed comprobado.
- **0.2.2**: «Bajar el plugin» vuelve a funcionar (faltaba .nojekyll y GitHub Pages no publicaba _meta.lua); si falla, dice qué archivo.
- **0.2.3**: «Lo que sigues» separado por fuente, cada una con su entrada en el índice del EPUB y en la portada.
- **0.2.4**: la edición ya no falla cuando el lector manda sus listas vacías como {} (así las codifica KOReader).
- **0.2.7**: un disparo de afuera (por ejemplo cron-job.org) con la entrada `programada` en `true` cuenta como la edición de las 5:17, así sale a tiempo aunque GitHub se atrase.
- **0.2.6** (plugin 0.1.2): la edición de las 5:17 se rehace aunque ya hayas hecho la de hoy a mano (antes se la saltaba), y trae otra vez lo que salió en la tuya más lo nuevo. El plugin baja esa versión aunque mida lo mismo, no la cambia mientras la estés leyendo y sigue mandando lo que subrayaste en la anterior. Vuelve a bajar el plugin desde la pestaña **Lector** para tenerlo.
- **0.2.5** (plugin 0.1.1): si el lector no logra mandar tus subrayados, ya no borra las ediciones viejas (antes podías perder subrayados de una edición borrada). Además nota cualquier cambio en un subrayado o una nota, aunque el texto mida lo mismo. Vuelve a bajar el plugin desde la pestaña **Lector** para tenerlo.
- **0.1.0**: primera versión. Generador con 9 secciones, plugin de KOReader con ida y vuelta (subrayados a Paideia, palabras al repaso) y página con los 5 estilos.
