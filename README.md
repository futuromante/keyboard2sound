# SoundBoard Piano

**keyboard2sound** · Teclado sonoro en app web con código público.

**[Abrir la demo en GitHub Pages](https://futuromante.github.io/keyboard2sound/)**

Piano web para tocar, escribir y leer la interpretación en un pentagrama. Funciona desde un servidor estático y conserva las tomas en la memoria de la pestaña.

## Abrir en la computadora

Si tenés el paquete de entrega, extraelo y entrá en `soundboard-piano`. Incluye el build precompilado. Con Python 3 podés abrirlo directamente:

```sh
python3 -m http.server 8080 --bind 127.0.0.1 --directory dist
```

Abrí [http://localhost:8080](http://localhost:8080). En Windows PowerShell, el comando habitual es:

```powershell
python -m http.server 8080 --bind 127.0.0.1 --directory dist
```

También podés usar `py -3` si instalaste el lanzador de Python. Desde un clon o si cambiás el código, instalá Node.js 22 o posterior con npm y ejecutá:

```sh
npm ci
npm run build
python3 -m http.server 8080 --bind 127.0.0.1 --directory dist
```

Para clonar el repositorio público:

```sh
git clone https://github.com/futuromante/keyboard2sound.git
cd keyboard2sound
npm ci
npm run build
```

Para modificar el código, ejecutá `npm run dev` y abrí [http://127.0.0.1:5173](http://127.0.0.1:5173). El servidor recompila TypeScript y copia HTML y CSS al guardarlos. Recargá la pestaña para ver los cambios. `PORT` configura el puerto de desarrollo.

En un celular conectado a la misma red local, serví el build con `python3 -m http.server 8080 --directory dist` y abrí `http://IP-DE-LA-COMPUTADORA:8080`. Usá el piano táctil para tocar y el campo Línea en vivo para escribir. La detección automática del layout depende del navegador y puede requerir localhost o HTTPS. El build admite una ruta como `/soundboard-piano/` porque todos los recursos usan rutas relativas. Después de cargarlo, la app funciona sin servicios externos ni cuenta.

## Tocar, escribir y guardar

1. Pulsá **Activar audio** y hacé foco en **Línea en vivo**. También podés tocar el piano mostrado en pantalla.
2. Probá un acorde con **Z C B**, una tecla negra con **S**, y la octava más aguda con **Q** o **2**. El campo de texto recibe la entrada nativa del navegador, incluido el carácter de la distribución activa. Los atajos, la edición del texto y la composición siguen a cargo del control nativo. Las notas se producen solo con las posiciones asignadas dentro del campo o al tocar el piano.
3. Usá **Enter** o **Guardar toma** para cerrar la línea. Enter sobre una línea vacía sin notas se ignora. Elegí una toma de la lista para ver su partitura. Volvé a la interpretación con **Volver a la toma en vivo** o tocando una nota.
4. Usá **Reproducir** para escuchar una toma. Podés seguir escribiendo y tocando. **Detener** o **Escape** desde Línea en vivo detienen el replay.
5. Ajustá el ritmo, el tempo y el volumen del acompañamiento. **Silenciar** baja a cero su bus de audio y mantiene el pulso. La toma guarda tus notas y el programa elegido en cada ataque. Exportá antes de recargar o cerrar.

### Registro y pestaña del proyecto

Se ven dos octavas a la vez. Con **−** y **+**, o con **Ctrl+←** y **Ctrl+→** desde Línea en vivo o el piano, podés desplazarlas de a una octava. El rango completo va de Do0 a Si7, con inicio en Do4–Si5. Si sostenés una nota mientras cambiás el registro, conserva su altura y se suelta con la misma tecla. El kit de batería mantiene sus números MIDI 36–59. Usá MIDI o SBP para guardar la altura exacta de una toma.

La pestaña **Sobre el proyecto** incluye una práctica y explica las decisiones técnicas. Podés volver al piano con la toma en curso.

### Distribución del teclado

| Octava | Blancas, de Do a Si | Negras, de Do♯ a La♯ |
|---|---|---|
| Do4–Si4 (fila inferior) | Z X C V B N M | S D G H J |
| Do5–Si5 (fila superior) | Q W E R T Y U | 2 3 5 6 7 |

Cada nota usa `KeyboardEvent.code`. La etiqueta parte de QWERTY, se actualiza con `navigator.keyboard.getLayoutMap()` si está disponible, y se aprende de `event.key` al tocar posiciones sin modificadores. La consulta se refresca al volver a la ventana y cuando el navegador emite el evento de cambio. En navegadores sin esa API, las posiciones se actualizan a medida que volvés a tocarlas. Las etiquetas muestran las teclas base. Según la distribución, Shift o AltGr pueden cambiar lo que aparece en el texto.

Para comprobar un cambio real, alterná entre QWERTY y AZERTY en el sistema. Volvé a la página y pulsá la posición física donde estaba Q. Debería sonar Do5 mientras la etiqueta pasa a A y el texto agrega una a. Repetí con Z y con la posición del 2. Si una combinación de tres teclas no reporta el tercer carácter ni ilumina la tecla, probá esas teclas por separado y luego otro acorde. Muchos teclados limitan ciertas combinaciones por su matriz. El piano táctil y el mouse permiten probar esas posiciones por separado.

## Formatos

| Extensión | Exportación | Importación |
|---|---|---|
| `.txt` | Una línea por toma, con el texto escrito. | Cada línea se interpreta con piano a corcheas al BPM actual, con la distribución detectada y las octavas visibles al importar. Cada carácter Unicode ocupa un paso y cada nota suena el 75% del paso. Los caracteres sin nota producen silencio. |
| `.mid` | Toma seleccionada, SMF 0 a 960 pulsos por negra. Preserva ataques, duraciones, acordes, programas, tempo y percusión, con redondeo al pulso MIDI. | Lee SMF 0 y 1 con división PPQ. Consolida pistas en una línea temporal y conserva el mapa de tempo. El lector omite pedales, controladores, bends y metadatos. |
| `.sbp` | Toma seleccionada con texto, eventos precisos, silencios y tempo. | La misma gramática permite escribir y editar una partitura en texto plano. |

Los archivos se importan localmente, con un máximo de 8 MB por archivo. MIDI guarda los datos musicales. El texto escrito se conserva en TXT o SBP.

Al importar TXT se comparan las etiquetas base del teclado sin distinguir mayúsculas. Se usan las posiciones informadas por el navegador o aprendidas al tocar, y QWERTY como respaldo para las posiciones que aún no se conocen. Si una etiqueta detectada coincide con una de respaldo, se usa la detectada. Por ejemplo, en AZERTY la posición física de `Q` se etiqueta `A` y al importar una `a` toca Do5 en el registro inicial, o Do6 si subiste una octava. El TXT se importa como piano. Si seleccionaste batería, se usa el último registro melódico.

El TXT sigue siendo texto plano, sin cabecera, y los archivos anteriores se pueden importar del mismo modo. Las notas resultantes dependen del teclado y el registro al importar. Usá MIDI o SBP si necesitás conservar alturas y duraciones exactas.

### Partitura textual SBP 1

Guardá el siguiente ejemplo como `acorde.sbp` en UTF-8:

```text
SBP 1
tempo 120
duracion 1700
texto "zcbs"
nota 0 430 1 0 95 C4 E4 G4
silencio 430 320
nota 750 200 1 0 92 C#4
cambio 1000 90
nota 1100 600 1 40 85 A4
```

- `tempo BPM` fija el tempo inicial. `cambio inicio_ms BPM` agrega un cambio.
- `duracion ms` es opcional y puede fijar el final de la toma, incluido un silencio final. `texto "…"` es una cadena JSON opcional.
- `nota inicio_ms duracion_ms canal programa velocidad altura [altura …]` admite acordes. Los canales van de 1 a 16, programas de 0 a 127 y velocidades de 1 a 127. Las alturas son números MIDI de 0 a 127 o nombres como `C4`, `F#4`, `Eb4`. Do4 es MIDI 60.
- `silencio inicio_ms duracion_ms` representa un hueco. Los huecos entre eventos también se deducen automáticamente. Una línea que empieza con punto y coma es un comentario.
- El canal 10 reserva las alturas MIDI para percusión. El kit asigna los golpes GM 36–47 a las posiciones de QWERTYU y sus teclas negras, y los golpes 48–59 a las posiciones de ZXCVBNM y sus teclas negras. La partitura los muestra con cruces y número MIDI. La envolvente de un golpe puede terminar antes de que se suelte la tecla.

## Cómo funciona y cómo ampliarlo

| Archivo | Responsabilidad |
|---|---|
| `src/keyboard.ts` | Cada posición física tiene una etiqueta, una altura MIDI y una posición visual. |
| `src/app.ts` | Captura orden y tiempos con un reloj monotónico. Separa voces en vivo, replay y acompañamiento. El replay programa sus voces en el reloj de Web Audio. |
| `src/audio.ts` | Convierte altura en frecuencia, suma parciales y aplica envolventes. Define el kit, los instrumentos y los ritmos. |
| `src/notation.ts` | Proyecta un registro temporal a compases de 4/4, cuantizados a corcheas o semicorcheas. Los ataques, las duraciones y los huecos se calculan por separado. |
| `src/formats.ts` | Lee y escribe texto, MIDI y SBP a partir del mismo modelo de eventos. |
| `public/` | HTML y CSS. TypeScript compila módulos JavaScript nativos, sin empaquetador. |

Para agregar un instrumento sintetizado, elegí un programa, agregá una entrada a `INSTRUMENTS` y un perfil con el mismo identificador en `tones`. Probá el balance con acordes y ajustá sus armónicos, ataque, caída, sostenimiento y liberación. Para un banco de muestras, implementá una voz con `AudioBufferSourceNode` y la interfaz `Voice`. Cargá WAV u OGG desde rutas relativas y asigná una muestra base por registro. Ajustá la afinación con `playbackRate = 2 ** ((nota - raíz) / 12)` y aplicá liberación a través de un nodo de ganancia propio de la voz. Registrá autoría, licencia y archivo de origen para cada muestra nueva. El MVP ya incluye todos sus perfiles en código.

La partitura utiliza clave de sol, renglón de percusión independiente si hace falta, escritura cromática con sostenidos y compás fijo de 4/4. Usa figuras y ligaduras para duraciones desplazadas o que cruzan compases, y muestra hasta 192 compases. Conserva el registro preciso para replay y exportación aunque la lectura visual esté cuantizada. Los programas MIDI ajenos a los diez presets se escuchan con un timbre representativo de su familia. El acompañamiento usa patrones de percusión originales y queda por fuera de la toma y de la exportación.

## Dependencias y licencias

| Recurso | Procedencia y función | Licencia |
|---|---|---|
| Aplicación, pruebas, perfiles de síntesis y patrones de ritmo | Código original de SoundBoard Piano. Los sonidos se sintetizan localmente. El repo no incluye muestras ni música de terceros. | MIT, ver `LICENSE`. Para un futuro banco de sonidos propio se propone CC0 si se puede dedicar bajo esos términos. |
| Tutorial y ejemplos de este README | Documentación original de SoundBoard Piano. | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), atribuir a SoundBoard Piano. |
| TypeScript | Compila y comprueba tipos durante el desarrollo. | Apache-2.0. |
| Playwright Core | Automatiza las pruebas de extremo a extremo con Chromium. | Apache-2.0. |

Las dependencias npm se usan en desarrollo y pruebas. El build usa APIs del navegador para audio, texto, SVG y archivos.

## Pruebas

```sh
npm ci
npm test
npx playwright-core install chromium
npm run test:browser
```

La prueba de navegador necesita Python 3 y Chromium, y levanta un servidor HTTP temporal. Si ya tenés Chromium, podés usar en Linux `CHROMIUM_PATH=/ruta/a/chromium npm run test:browser`. `PYTHON` selecciona el ejecutable alternativo. La suite verifica build, teclado físico y virtual, acordes, replay concurrente, acompañamiento, archivos descargados y reimportados, un cambio simulado de layout, vista móvil y servidor de desarrollo. La prueba manual de layout de sistema está indicada arriba.
