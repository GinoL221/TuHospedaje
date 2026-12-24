# Demo pública

Stack para publicar una demo de TuHospedaje detrás de un proxy HTTPS existente. Usa las mismas imágenes y el mismo perfil que producción, con el modo demo activado.

## Qué puede hacer un visitante

| Cuenta | Permitido | Bloqueado |
| --- | --- | --- |
| Huésped | Buscar, guardar favoritos, reservar, cancelar y opinar sobre una estadía terminada | Reenviar el correo de bienvenida y cambiar la contraseña |
| Administrador | Ver todo el panel, y lo mismo que el huésped con sus propias reservas | Guardar cualquier cambio del panel |

Para que un visitante no le arruine la demo al resto:

- las estadías son de hasta 14 noches;
- cada dirección puede hacer hasta 20 cambios y 20 ingresos por minuto. No hay límite por cuenta, porque las dos son compartidas. El proxy tiene que ver la dirección real de cada visitante;
- los contenedores tienen topes de memoria, procesador, procesos y registros.

No se crean cuentas nuevas ni se suben imágenes. No se envían correos. El bloqueo está en el servidor (`DemoModeFilter`): solo pasan las escrituras de una lista, así que un endpoint nuevo nace bloqueado.

Las dos contraseñas son públicas: la página de ingreso las usa para entrar con un clic. No las reutilices en ningún otro lugar. Los datos que cargue un visitante los ven los demás hasta el próximo reinicio.

## Requisitos

- Docker 25 o posterior con Compose y una red externa `web` compartida con el proxy.
- Alrededor de 900 MB de memoria libre. Durante el reinicio no corren dos backends a la vez.
- Una copia del repositorio: el stack usa las fotos de `assets/` y un script de `ops/`.
- Que ningún otro contenedor de la red `web` se llame `backend`. `reset.sh` lo comprueba y se detiene si encuentra uno.

## Primera puesta en marcha

1. Creá los secretos. El script no pisa un `demo.env` existente:

   ```bash
   ./init.sh https://demo.example.com <imagen backend> <imagen frontend>
   ```

   Usá imágenes por digest (`ghcr.io/...@sha256:...`), que son las que publica el CI.

2. Cargá los datos y arrancá:

   ```bash
   ./reset.sh
   ```

3. Agregá el sitio en el proxy. Con Caddy:

   ```
   demo.example.com {
   	reverse_proxy tuhospedaje-demo:8080
   }
   ```

## Reinicio nocturno

`reset.sh` borra la base, vuelve a cargarla y reinicia la demo, que queda fuera de servicio durante ese lapso. Las fechas de las estadías se calculan al cargar, por eso conviene correrlo todas las noches:

```cron
0 5 * * * cd /ruta/al/repo/deploy/demo && { ./reset.sh || { sleep 600; ./reset.sh; }; } >> reset.log 2>&1
```

Si la carga falla tres veces, la demo queda caída y el motivo figura en `reset.log`. Por eso el cron vuelve a intentar a los diez minutos.

## Operación

- **Actualizar:** cambiá `BACKEND_IMAGE` y `FRONTEND_IMAGE` en `demo.env` y corré `./reset.sh`.
- **Volver atrás:** poné las imágenes anteriores y corré `./reset.sh`.
- **Detener:** `docker compose --env-file demo.env down`. Con `-v` también borra los datos, que se pueden volver a cargar.

No hace falta backup: todo lo que hay en la demo se regenera.
