package hka

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strconv"
	"strings"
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

func tokenCacheKey(creds Credentials) string {
	h := sha256.Sum256([]byte(creds.TokenEmpresa + "\x00" + creds.TokenPassword))
	return hex.EncodeToString(h[:])
}

func parseRESTExpiry(exp string) (time.Time, bool) {
	exp = strings.TrimSpace(exp)
	if exp == "" {
		return time.Time{}, false
	}
	// Intentar formatos comunes (epoch seconds/millis, RFC3339, formatos HKA).
	if n, err := strconv.ParseInt(exp, 10, 64); err == nil {
		// Heurística: millis si es muy grande.
		if n > 1_000_000_000_000 {
			return time.UnixMilli(n), true
		}
		if n > 1_000_000_000 {
			return time.Unix(n, 0), true
		}
	}
	for _, layout := range []string{time.RFC3339, "2006-01-02T15:04:05-07:00", "2006-01-02 15:04:05", "2006-01-02T15:04:05"} {
		if t, err := time.Parse(layout, exp); err == nil {
			return t, true
		}
	}
	return time.Time{}, false
}

func (c *Client) restHTTPClient() *http.Client {
	if c.restHTTP != nil {
		return c.restHTTP
	}
	return &http.Client{Timeout: 30 * time.Second}
}

func (c *Client) cachedRESTToken(creds Credentials) (string, bool) {
	c.tokenMu.Lock()
	defer c.tokenMu.Unlock()
	key := tokenCacheKey(creds)
	ct, ok := c.tokens[key]
	if !ok || ct.token == "" {
		return "", false
	}
	// Margen de seguridad para evitar usar token a punto de expirar.
	if time.Now().Add(60 * time.Second).After(ct.expires) {
		delete(c.tokens, key)
		return "", false
	}
	return ct.token, true
}

func (c *Client) cacheRESTToken(creds Credentials, token, expiracion string) {
	exp, ok := parseRESTExpiry(expiracion)
	if !ok {
		// Sin expiración parseable: cache corta defensiva.
		exp = time.Now().Add(5 * time.Minute)
	}
	c.tokenMu.Lock()
	c.tokens[tokenCacheKey(creds)] = cachedToken{token: token, expires: exp}
	c.tokenMu.Unlock()
}

func (c *Client) restAuthToken(ctx context.Context, creds Credentials) (string, error) {
	if c.restBase == "" {
		return "", fmt.Errorf("RESTBase no configurado (requerido para métodos REST como ListaDocumentos)")
	}
	if tok, ok := c.cachedRESTToken(creds); ok {
		return tok, nil
	}
	payload, _ := json.Marshal(restAuthRequest{Usuario: creds.TokenEmpresa, Clave: creds.TokenPassword})
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.restBase+"/Autenticacion", bytes.NewReader(payload))
	if err != nil {
		return "", err
	}
	req.Header.Set("Content-Type", "application/json")
	res, err := c.restHTTPClient().Do(req)
	if err != nil {
		return "", &NetworkError{Cause: err}
	}
	defer res.Body.Close()
	b, _ := io.ReadAll(io.LimitReader(res.Body, 2<<20))
	var ar restAuthResponse
	if err := json.Unmarshal(b, &ar); err != nil {
		return "", fmt.Errorf("auth REST: http=%d respuesta inválida: %w body=%s", res.StatusCode, err, string(b))
	}
	if ar.Codigo != "200" || ar.Token == "" {
		return "", &HKAError{Code: types.ReturnCode(ar.Codigo), Message: ar.Mensaje, Raw: string(b)}
	}
	c.cacheRESTToken(creds, ar.Token, ar.Expiracion)
	return ar.Token, nil
}

func retryAfterDelay(header string, fallback time.Duration) time.Duration {
	header = strings.TrimSpace(header)
	if header == "" {
		return fallback
	}
	if secs, err := strconv.Atoi(header); err == nil && secs >= 0 {
		return time.Duration(secs) * time.Second
	}
	if t, err := http.ParseTime(header); err == nil {
		d := time.Until(t)
		if d > 0 {
			return d
		}
	}
	return fallback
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
		res, err := c.restHTTPClient().Do(httpReq)
		if err != nil {
			return nil, &NetworkError{Cause: err}
		}
		b, _ := io.ReadAll(io.LimitReader(res.Body, 8<<20))
		res.Body.Close()
		var out types.ListDocumentsResponse
		if err := json.Unmarshal(b, &out); err != nil {
			// rate limit may return non-JSON
			if res.StatusCode == 429 || res.StatusCode == 503 {
				wait := retryAfterDelay(res.Header.Get("Retry-After"), 31*time.Second)
				lastErr = fmt.Errorf("ListaDocumentos REST: http=%d (rate limit), reintentar en %s", res.StatusCode, wait)
				select {
				case <-ctx.Done():
					return nil, ctx.Err()
				case <-time.After(wait):
				}
				continue
			}
			return nil, fmt.Errorf("ListaDocumentos REST: http=%d respuesta inválida: %w body=%s", res.StatusCode, err, string(b))
		}
		if (string(out.Code) == "203" || res.StatusCode == 429) && attempt == 0 {
			wait := retryAfterDelay(res.Header.Get("Retry-After"), 31*time.Second)
			select {
			case <-ctx.Done():
				return nil, ctx.Err()
			case <-time.After(wait):
			}
			continue
		}
		if !out.Code.IsSuccess() && string(out.Code) != "102" {
			return nil, &HKAError{Code: out.Code, Message: out.Message, Raw: string(b)}
		}
		return &out, nil
	}
	if lastErr != nil {
		return nil, lastErr
	}
	return nil, fmt.Errorf("ListaDocumentos REST: rate limit agotado tras reintentos")
}
