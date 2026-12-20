# Serverless / Functions — HKA-SDK

Objetivo: desplegar la caja de herramientas de facturación lo más cerca posible del desarrollador (funciones, serverless, contenedores) sin exponer secretos.

## Opción A (recomendada): Gateway como función/contenedor HTTP

El gateway (`cmd/hka-gateway`) es un `http.Handler` estándar. Funciona en cualquier runtime HTTP.

### Cloud Run / Fly / Railway / container
```bash
docker build -t hka-gateway .
docker run -p 8080:8080 \
  -e HKA_ENDPOINT=https://demoemision.thefactoryhka.com.pa/ws/obj/v1.0/Service.svc \
  hka-gateway
```
Cloud Run: mismo contenedor, puerto 8080, escala a cero.

### AWS Lambda (Function URL / API Gateway) — Go
Usa el handler estándar con un adaptador. Ejemplo (módulo separado, no contamina el SDK):

```go
// examples/serverless/aws-lambda/main.go
package main

import (
    "context"
    "os"
    "time"

    "github.com/aws/aws-lambda-go/events"
    "github.com/aws/aws-lambda-go/lambda"
    "github.com/awslabs/aws-lambda-go-api-proxy/httpadapter"

    hka "github.com/angelnereira/hka-sdk"
    "github.com/angelnereira/hka-sdk/gateway"
)

func main() {
    endpoint := os.Getenv("HKA_ENDPOINT")
    var client *hka.Client
    if endpoint == "" { client = hka.NewDemo() } else { client = hka.New(&hka.Config{Endpoint: endpoint, Timeout: 60*time.Second}) }
    mux := gateway.NewHandler(client).Routes()
    adapter := httpadapter.New(mux)
    lambda.Start(func(ctx context.Context, req events.APIGatewayProxyRequest) (events.APIGatewayProxyResponse, error) {
        return adapter.ProxyWithContext(ctx, req)
    })
}
```

Dependencias del ejemplo (solo en ese módulo):
```bash
go get github.com/aws/aws-lambda-go github.com/awslabs/aws-lambda-go-api-proxy
```

### Vercel (Go serverless function)
```go
// api/index.go
package handler
import (
    "net/http"
    "os"
    "time"
    hka "github.com/angelnereira/hka-sdk"
    "github.com/angelnereira/hka-sdk/gateway"
)
var mux http.Handler
func init() {
    ep := os.Getenv("HKA_ENDPOINT")
    var c *hka.Client
    if ep == "" { c = hka.NewDemo() } else { c = hka.New(&hka.Config{Endpoint: ep, Timeout: 60*time.Second}) }
    mux = gateway.NewHandler(c).Routes()
}
func Handler(w http.ResponseWriter, r *http.Request) { mux.ServeHTTP(w, r) }
```
> Nota: Vercel Go runtime tiene límites/particularidades; para producción estable preferir contenedor (Cloud Run/Fly) o Lambda.

### Google Cloud Functions (Go 1.x HTTP)
```go
package function
import (
    "net/http"
    "os"
    hka "github.com/angelnereira/hka-sdk"
    "github.com/angelnereira/hka-sdk/gateway"
)
var mux http.Handler
func init() {
    c := hka.New(&hka.Config{Endpoint: os.Getenv("HKA_ENDPOINT")})
    mux = gateway.NewHandler(c).Routes()
}
func HKA(w http.ResponseWriter, r *http.Request) { mux.ServeHTTP(w, r) }
```

## Opción B: Llamar al gateway desde funciones JS/TS (edge/serverless)

Cuando tu runtime es JS/TS (Vercel Edge, Next.js, Cloudflare Workers, Deno), despliega el gateway (Opción A) y llama por HTTP:

```ts
// Vercel/Next.js server action o route handler
export async function POST(req: Request) {
  const body = await req.json();
  const r = await fetch(process.env.HKA_GATEWAY_URL + "/v1/documents/send", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-HKA-Token-Empresa": process.env.HKA_TOKEN_EMPRESA!,
      "X-HKA-Token-Password": process.env.HKA_TOKEN_PASSWORD!,
    },
    body: JSON.stringify(body),
  });
  return new Response(await r.text(), { status: r.status, headers: { "Content-Type": "application/json" } });
}
```

```js
// Cloudflare Worker (proxy mínimo)
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    return fetch(env.HKA_GATEWAY_URL + url.pathname, {
      method: request.method,
      headers: {
        "Content-Type": "application/json",
        "X-HKA-Token-Empresa": env.HKA_TOKEN_EMPRESA,
        "X-HKA-Token-Password": env.HKA_TOKEN_PASSWORD,
      },
      body: request.method === "GET" ? undefined : await request.text(),
    });
  }
}
```

## Opción C: Usar el SDK Go directamente (in-process, sin gateway)

Para backends Go/Lambda Go, importa el SDK y llama `client.Send(...)` directamente — cero HTTP extra, máxima seguridad.

## Configuración

| Variable | Descripción |
|---|---|
| `HKA_ENDPOINT` | URL SOAP HKA. Vacío = demo. |
| `HKA_TOKEN_EMPRESA` | Token empresa (secreto). |
| `HKA_TOKEN_PASSWORD` | Token password (secreto). |
| `ADDR` | Puerto gateway (default `:8080`). |

## Recomendaciones de producción

- Timeout 30-60s; HKA puede tardar. Configurar timeout de función >= timeout cliente.
- Idempotencia en tu capa: guarda tu `numero`/clave antes de reintentar; consulta `status` antes de reenviar.
- No loguear bodies con datos sensibles ni credenciales.
- Separar demo/prod por endpoint + credenciales.
- Validar con `/v1/documents/build` antes de `/send` en flujos interactivos.
