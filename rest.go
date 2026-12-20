package hka

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"time"

	"github.com/angelnereira/hka-sdk/types"
)

type restAuthRequest struct {
	Usuario string `json:"usuario"`
	Clave   string `json:"clave"`
}
type restAuthResponse struct {
	Codigo     string `json:"codigo"`
	Mensaje    string `json:"mensaje"`
	Token      string `json:"token"`
	Expiracion string `json:"expiracion"`
}

func (c *Client) restAuthToken(ctx context.Context, creds Credentials) (string, error) {
	if c.restBase == "" {
		return "", fmt.Errorf("RESTBase no configurado (requerido para métodos REST como ListaDocumentos)")
	}
	payload, _ := json.Marshal(restAuthRequest{Usuario: creds.TokenEmpresa, Clave: creds.TokenPassword})
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.restBase+"/Autenticacion", bytes.NewReader(payload))
	if err != nil {
		return "", err
	}
	req.Header.Set("Content-Type", "application/json")
	hc := &http.Client{Timeout: 30 * time.Second}
	res, err := hc.Do(req)
	if err != nil {
		return "", &NetworkError{Cause: err}
	}
	defer res.Body.Close()
	b, _ := io.ReadAll(res.Body)
	var ar restAuthResponse
	if err := json.Unmarshal(b, &ar); err != nil {
		return "", fmt.Errorf("auth REST: http=%d respuesta inválida: %w body=%s", res.StatusCode, err, string(b))
	}
	if ar.Codigo != "200" || ar.Token == "" {
		return "", &HKAError{Code: types.ReturnCode(ar.Codigo), Message: ar.Mensaje, Raw: string(b)}
	}
	return ar.Token, nil
}

func (c *Client) listDocumentsREST(ctx context.Context, creds Credentials, req types.ListDocumentsRequest) (*types.ListDocumentsResponse, error) {
	token, err := c.restAuthToken(ctx, creds)
	if err != nil {
		return nil, err
	}
	payload, _ := json.Marshal(req)
	var lastErr error
	for attempt := 0; attempt < 2; attempt++ {
		httpReq, err := http.NewRequestWithContext(ctx, http.MethodPost, c.restBase+"/ListaDocumentos", bytes.NewReader(payload))
		if err != nil {
			return nil, err
		}
		httpReq.Header.Set("Content-Type", "application/json")
		httpReq.Header.Set("Authorization", "Bearer "+token)
		hc := &http.Client{Timeout: 30 * time.Second}
		res, err := hc.Do(httpReq)
		if err != nil {
			return nil, &NetworkError{Cause: err}
		}
		b, _ := io.ReadAll(res.Body)
		res.Body.Close()
		var out types.ListDocumentsResponse
		if err := json.Unmarshal(b, &out); err != nil {
			// rate limit may return non-JSON
			if res.StatusCode == 429 || res.StatusCode == 503 {
				lastErr = fmt.Errorf("ListaDocumentos REST: http=%d (rate limit), reintentar en 30s", res.StatusCode)
				select { case <-ctx.Done(): return nil, ctx.Err(); case <-time.After(31 * time.Second): }
				continue
			}
			return nil, fmt.Errorf("ListaDocumentos REST: http=%d respuesta inválida: %w body=%s", res.StatusCode, err, string(b))
		}
		if string(out.Code) == "203" && attempt == 0 {
			select { case <-ctx.Done(): return nil, ctx.Err(); case <-time.After(31 * time.Second): }
			continue
		}
		if !out.Code.IsSuccess() && string(out.Code) != "102" {
			return nil, &HKAError{Code: out.Code, Message: out.Message, Raw: string(b)}
		}
		return &out, nil
	}
	return nil, lastErr
}
