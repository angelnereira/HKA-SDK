#!/usr/bin/env bash
set -euo pipefail
BASE="${1:-http://localhost:8080}"

echo "== health =="
curl -sf "$BASE/healthz" && echo

echo "== build (dry-run, no creds) =="
curl -sf "$BASE/v1/documents/build" -H 'Content-Type: application/json' -d '{
  "tipo":"01","numero":1,"punto":1,
  "cliente":{"tipo":"contribuyente","ruc":"155596713-2-2015","dv":"59","razonSocial":"Mi Cliente S.A.","direccion":"Ave. La Paz"},
  "items":[{"descripcion":"Servicio","cantidad":1,"precioUnitario":100,"tasaITBMS":"01"}]
}' | python3 -m json.tool | head -20

echo "== catalog =="
curl -sf "$BASE/v1/catalog/provincias" | python3 -m json.tool | head -10

echo "SMOKE OK (endpoints sin credenciales). Para send/status/pdf/xml/email/folios/ruc exporta HKA_TOKEN_EMPRESA/HKA_TOKEN_PASSWORD y usa la colección Postman."
