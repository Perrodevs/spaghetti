# Spaghetti

**Suelta un agujero negro en cualquier página web.**

[Pruébalo en su página](https://perrodevs.github.io/spaghetti/) | [English](README.md)

[![Una página de noticias cayendo en un agujero negro: las palabras se sueltan y la foto se estira](docs/demo.webp)](https://perrodevs.github.io/spaghetti/)

Le picas al icono y la página empieza a caer. Las palabras se sueltan una por una, las imágenes se estiran como fideos y la luz se dobla alrededor del agujero. Cuando ya no queda nada, la página renace tal como estaba.

El nombre viene de la [espaguetización](https://es.wikipedia.org/wiki/Espaguetizaci%C3%B3n), que es lo que la gravedad le hace a todo lo que cae en un agujero negro.

## Instalar con tu agente

Pégale esto a tu agente:

```text
Descarga https://github.com/Perrodevs/spaghetti en una carpeta permanente, lee README.es.md y ayúdame a instalar Spaghetti en Chrome. Antes de instalarla, dime qué permisos pide.
```

## Instalar a mano

Necesitas Chrome 116 o posterior.

1. [Descarga el ZIP](https://github.com/Perrodevs/spaghetti/archive/refs/heads/main.zip) y descomprímelo en una carpeta que no vayas a mover ni borrar.
2. Abre `chrome://extensions`, activa **Modo de desarrollador**, elige **Cargar descomprimida** y selecciona la carpeta que tiene `manifest.json`.
3. Fija Spaghetti desde el icono de rompecabezas.

## Usar

| Haz esto | Para |
| --- | --- |
| Clic en el icono, o `Alt+Shift+S` | Soltar el agujero negro |
| Arrastrar el agujero | Moverlo y aplazar el final |
| `Esc`, o clic otra vez en el icono | Recuperar la página |

No funciona en las páginas internas de Chrome ni en su tienda. Ahí el icono muestra un **!**.

## Tu página está a salvo

Spaghetti nunca modifica la página. Dibuja encima una copia animada, hecha con una foto de lo que se ve en la pestaña, y la quita al final. Lo que hayas escrito sigue ahí.

Solo puede ver una pestaña cuando le picas al icono. La foto se queda en tu navegador, no se guarda y no se envía.

## Cómo funciona

- `background.js` toma la foto y arranca la animación.
- `spaghetti.js` la corta en palabras e imágenes. Cada pieza es una rejilla cuyos puntos caen a distinta velocidad, y eso la estira.
- El agujero se dibuja en WebGL siguiendo rayos de luz por un espacio curvo (la solución de Schwarzschild). La página a su alrededor se dobla con una fórmula de lente más sencilla, y las velocidades de caída se eligieron para que se vea bien, no para ser exactas.

## Licencia

[MIT](LICENSE). Hecho por [poshoDEV](https://github.com/Perrodevs). La página usa la letra Anybody, con licencia [OFL](docs/OFL.txt).
