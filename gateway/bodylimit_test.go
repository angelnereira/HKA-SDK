package gateway

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestBuildOnly_RejectsOversizedBody(t *testing.T) {
	h := NewHandler(nil)
	body := `{"tipo":"01","items":[{"descripcion":"` + strings.Repeat("x", int(maxBodyBytes)+1024) + `"}]}`
	r := httptest.NewRequest(http.MethodPost, "/v1/documents/build", strings.NewReader(body))
	w := httptest.NewRecorder()
	h.Routes().ServeHTTP(w, r)
	if w.Code != http.StatusBadRequest {
		t.Fatalf("status=%d body=%s", w.Code, w.Body.String())
	}
}
