# Política de seguridad

## Reportar un fallo

No abras un *issue* público: así el fallo quedaría a la vista antes de arreglarse. Usa el canal privado de GitHub:
[Reportar en privado](https://github.com/AleReyes77/aftermath/security/advisories/new).

Cuenta qué versión probaste, los pasos para repetirlo y qué podría lograr un atacante. Recibirás una primera respuesta en
un plazo de 7 días. Prueba solo en tu propia copia, nunca contra el sitio publicado ni con datos de otras personas.

## Cómo se protege el sistema

- Por defecto solo se abre en tu equipo. Para publicarlo exige una dirección y una contraseña; sin ellas no arranca.
- Rechaza envíos desde otra web y direcciones que no conoce (DNS rebinding), y limita las simulaciones por visitante para cuidar tu cuenta de IA.
- La clave de la IA vive en `.env`, fuera de git, y nunca llega al navegador.
- Las cabeceras impiden que otra web muestre la página en un marco.

## Cómo se protege el repositorio

- A `main` solo se llega con un *pull request* y commits firmados, después de pasar las pruebas. No se puede reescribir ni borrar.
- CodeQL analiza el código, Dependabot vigila las bibliotecas y GitHub rechaza los envíos que contengan claves.
- Cada versión de `main` queda firmada por GitHub junto con la lista de sus bibliotecas (SBOM). Para comprobar que una copia
  es la original, descarga `codigo-….tar` de la ejecución de «Cadena de suministro» y usa:
  `gh attestation verify codigo-….tar --repo AleReyes77/aftermath`
