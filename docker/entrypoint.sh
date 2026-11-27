#!/bin/sh
# Prepara la base de datos antes de arrancar la aplicación.
set -e

echo "[inicio] Sincronizando el esquema de la base de datos..."
intentos=0
until npx prisma db push --skip-generate >/dev/null 2>&1; do
  intentos=$((intentos + 1))
  if [ "$intentos" -ge 30 ]; then
    echo "[error] No se pudo conectar con la base de datos tras 30 intentos." >&2
    npx prisma db push --skip-generate
    exit 1
  fi
  echo "[inicio] Base de datos no disponible aún (intento $intentos/30)..."
  sleep 2
done
echo "[inicio] Esquema sincronizado."

echo "[inicio] Inicializando roles y administrador..."
node prisma/inicializar.js

if [ "$SEED_DATOS_EJEMPLO" = "true" ]; then
  echo "[inicio] Cargando datos de ejemplo (SEED_DATOS_EJEMPLO=true)..."
  node prisma/seed.js
fi

echo "[inicio] Arrancando la aplicación en el puerto ${PORT:-3000}..."
exec "$@"
