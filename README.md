# AgroCalibra - Orden de Pulverización

App web para armar órdenes de pulverización terrestre: tanques, orden de carga, calibración y envío por WhatsApp. Funciona sin señal una vez instalada.

## Instalarla en el celular
1. Abrir https://juanfra305-collab.github.io/agrocalibra/ una vez con señal.
2. Android: menú de Chrome > "Instalar app". iPhone: Compartir > "Agregar a inicio".

Los datos que se cargan quedan solo en ese teléfono.

## Cambiar el código
- calc.js: motor de cálculo. mezclas.js: avisos de mezcla y sus fuentes. guardados.js: historial, productos y contratistas. app.js: interfaz, WhatsApp y PDF. index.html: formulario. input.css: estilos (Tailwind).
- Para probar: npm install, npm test y npm run build. La app armada queda en _site.
- Cada cambio en la rama main se publica solo. Subir la versión V en sw.js para que los celulares se actualicen.
