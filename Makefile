.PHONY: test gateway smoke lint-openapi clients

test:
	go test ./...

gateway:
	go run ./cmd/hka-gateway

smoke:
	./scripts/smoke-gateway.sh $(BASE)

lint-openapi:
	@echo "Valida specs (requiere npx):"
	npx --yes @redocly/cli@latest lint openapi.yaml
	npx --yes @redocly/cli@latest lint docs/api/openapi-hka-provider-rest.yaml

clients:
	@echo "Genera clientes (requiere openapi-generator-cli):"
	npx --yes @openapitools/openapi-generator-cli generate -i openapi.yaml -g typescript-fetch -o ./dist/client-ts
	npx --yes @openapitools/openapi-generator-cli generate -i openapi.yaml -g python -o ./dist/client-py
