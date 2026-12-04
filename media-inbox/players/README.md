# Subir imágenes de jugadores

Todo lo que subas aquí se reduce de tamaño solo y pasa a la biblioteca
`public/media/players/`, lista para artículos, publicaciones y el MVP.

## Pasos (teléfono o computadora)

1. **Ponle nombre al archivo:** nombre y apellido, con guiones.
   Ejemplo: `alex-iwobi.jpg`. También sirven `.png` y `.webp`. `.heic` no.
2. Abre en el **navegador** (no en la app de GitHub) e inicia sesión:
   <https://github.com/benditofantasy/benditofantasy-web/upload/main/media-inbox/players>
3. Toca **choose your files** y elige una o varias imágenes.
4. Deja marcado **Commit directly to the `main` branch**.
5. Toca **Commit changes**.

No hace falta cambiar el tamaño.

### En iPhone: cómo cambiar el nombre

Las fotos suelen subirse con nombres como `image.jpg`, que se rechazan. Guarda
la imagen en la app **Archivos** (en Fotos: Compartir → Guardar en Archivos),
mantén pulsado el archivo, elige **Renombrar** y súbelo desde ahí.

## Cuándo se puede usar

En unos minutos. La imagen desaparece de esta carpeta (es lo normal) y queda en:

- En el repo: `public/media/players/alex-iwobi.jpg`
- En un artículo o tarjeta: `/media/players/alex-iwobi.jpg`

En un teléfono o en la web de la página, espera a que termine el despliegue de
Vercel. Para ver el nombre final: pestaña **Actions** → *Player images and
gameweek MVP* → la última ejecución → **Summary**.

## Si el nombre ya existe

Nunca se reemplaza una imagen, porque puede estar en uso. La nueva se guarda
como `alex-iwobi-2.jpg` (luego `-3`, etc.).

## MVP de la jornada

Cuando FPL termina de revisar la jornada, la tarjeta "Rey de la Jornada" se
publica sola si la biblioteca tiene una imagen del MVP. No tienes que hacer nada
más. Se revisa con cada subida y una vez al día.

- **Importa el nombre:** usa nombre y apellido del jugador. Nombres como
  `kane-england.jpg` sirven para artículos, pero no cuentan para el MVP.
- **Si hay varias imágenes del jugador:** usa la del nombre más completo y, con
  el mismo nombre, la más nueva (`-3` antes que `-2`).

## Si algo falla

Se abre un aviso en **Issues** llamado "⚠️ MVP publish failing". El registro dice
qué archivo se rechazó y por qué. Ese archivo se queda aquí: bórralo y súbelo
corregido.
