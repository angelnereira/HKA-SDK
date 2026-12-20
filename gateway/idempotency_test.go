package gateway

import (
	"testing"
	"time"

	hka "github.com/angelnereira/hka-sdk"
)

func TestIdempotencyStore(t *testing.T) {
	h := NewHandler(nil)
	creds := hka.Credentials{TokenEmpresa: "E", TokenPassword: "P"}
	k := h.idemKey(creds, "abc-123")
	if k == "" { t.Fatal("empty key") }
	if k2 := h.idemKey(creds, "abc-123"); k2 != k { t.Fatal("not deterministic") }
	if k3 := h.idemKey(hka.Credentials{TokenEmpresa: "OTHER", TokenPassword: "P"}, "abc-123"); k3 == k {
		t.Fatal("different tenant should differ")
	}
	if !h.idemSetInflight(k) { t.Fatal("first inflight should win") }
	if h.idemSetInflight(k) { t.Fatal("second inflight should conflict") }
	if e, ok := h.idemGet(k); !ok || !e.inflight { t.Fatalf("expected inflight entry: %+v ok=%v", e, ok) }
	h.idemSetDone(k, 200, []byte(`{"ok":true}`))
	e, ok := h.idemGet(k)
	if !ok || e.inflight || e.status != 200 || string(e.body) != `{"ok":true}` {
		t.Fatalf("unexpected done entry: %+v ok=%v", e, ok)
	}
	h.idemClear(k)
	if _, ok := h.idemGet(k); ok { t.Fatal("expected cleared") }
}

func TestIdempotencyTTLExpiry(t *testing.T) {
	h := NewHandler(nil)
	h.idem["x"] = idemEntry{status: 200, body: []byte("ok"), createdAt: time.Now().Add(-25 * time.Hour)}
	if _, ok := h.idemGet("x"); ok { t.Fatal("expected expired") }
}
